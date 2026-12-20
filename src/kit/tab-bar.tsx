import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Pin from 'lucide-react/icons/pin'
import Plus from 'lucide-react/icons/plus'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import { holdSelection, useValue, type ValueProps } from './shared'

export interface TabBarItem {
  id: string
  label: string
  icon?: ReactNode
  /** Show an unsaved/modified dot indicator. */
  dirty?: boolean
  /** Pinned tabs stay compact at the start of the strip and cannot be closed. */
  pinned?: boolean
  /** Override whether this tab can be closed. Ignored when `pinned` is true. */
  closable?: boolean
  disabled?: boolean
}

export interface TabBarProps extends ValueProps<string> {
  label: string
  items: readonly TabBarItem[]
  /** Default closability for non-pinned tabs. Defaults to `true`. */
  closable?: boolean
  /** Called when a tab is closed via its close button, middle-click, or Delete/Backspace. */
  onClose?: (id: string) => void
  /** Called when the add-tab button is activated. Omit to hide the `+` button. */
  onAdd?: () => void
  /** Accessible name for the add-tab button. Defaults to `'New tab'`. */
  addLabel?: string
  /** Called after drag or Alt+Arrow reordering. */
  onReorder?: (items: TabBarItem[], fromIndex: number, toIndex: number) => void
  /** Allow closing the focused closable tab with Delete or Backspace. Defaults to `true`. */
  closeOnDelete?: boolean
  /** Optional controls rendered at the trailing end of the strip. */
  trailing?: ReactNode
}

const DRAG_THRESHOLD = 4

function prefersReducedMotion(el: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (el?.closest('[data-motion="reduced"]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function reorderList<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

function partitionBounds(items: readonly TabBarItem[], pinned: boolean): [number, number] {
  let first = -1
  let last = -1
  for (let i = 0; i < items.length; i++) {
    if (Boolean(items[i].pinned) === pinned) {
      if (first === -1) first = i
      last = i
    }
  }
  return [first, last]
}

export function TabBar({
  label,
  items = [],
  closable = true,
  onClose,
  onAdd,
  addLabel = 'New tab',
  onReorder,
  closeOnDelete = true,
  trailing,
  ...valueProps
}: TabBarProps) {
  const baseId = useId()
  const helpId = `${baseId}-help`
  const firstEnabled = items.find((item) => !item.disabled)?.id ?? ''
  const [active, setActive] = useValue(valueProps, firstEnabled)
  const [focused, setFocused] = useState(active || firstEnabled)
  const [overflow, setOverflow] = useState({ start: false, end: false })
  const [announcement, setAnnouncement] = useState('')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOrder, setDragOrder] = useState<TabBarItem[] | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef(new Map<string, HTMLDivElement>())
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())
  const prevLeftsRef = useRef<Map<string, number> | null>(null)
  const animationsRef = useRef(new Map<string, Animation>())
  const pendingFocusIdRef = useRef<string | null>(null)
  const suppressClickRef = useRef(false)
  const lastAnnouncementRef = useRef('')
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const dragLiveRef = useRef<{
    id: string
    anchorLeft: number
    startX: number
    lastClientX: number
  } | null>(null)

  const itemsRef = useRef(items)
  const onReorderRef = useRef(onReorder)
  itemsRef.current = items
  onReorderRef.current = onReorder

  const renderedItems = dragOrder ?? items
  const orderSignature = renderedItems.map((item) => item.id).join('\0')

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  function isClosable(item: TabBarItem) {
    if (!onClose || item.pinned || item.disabled) return false
    return item.closable ?? closable
  }

  function snapshotPositions() {
    if (prefersReducedMotion(scrollRef.current)) {
      prevLeftsRef.current = null
      return
    }
    const map = new Map<string, number>()
    for (const [id, node] of itemRefs.current) {
      map.set(id, node.getBoundingClientRect().left)
    }
    prevLeftsRef.current = map
  }

  // FLIP-animate sibling tabs on reorder, keep the dragged tab pinned under
  // the pointer across DOM slot swaps, and restore pending focus after close/reorder.
  useLayoutEffect(() => {
    const live = dragLiveRef.current
    if (live && draggingId === live.id) {
      const node = itemRefs.current.get(live.id)
      if (node) {
        const rect = node.getBoundingClientRect()
        const prevDx = parseFloat(node.dataset.dx ?? '0') || 0
        const naturalLeft = rect.left - prevDx
        const desiredLeft = live.anchorLeft + (live.lastClientX - live.startX)
        const nextDx = desiredLeft - naturalLeft
        node.dataset.dx = String(nextDx)
        node.style.transform = `translate3d(${nextDx}px, 0, 0)`
      }
    }

    const prev = prevLeftsRef.current
    prevLeftsRef.current = null
    if (prev && !prefersReducedMotion(scrollRef.current)) {
      for (const [id, node] of itemRefs.current) {
        if (id === draggingId) continue
        const before = prev.get(id)
        if (before === undefined) continue
        const existing = animationsRef.current.get(id)
        if (existing) {
          existing.cancel()
          animationsRef.current.delete(id)
        }
        const after = node.getBoundingClientRect().left
        const dx = before - after
        if (Math.abs(dx) < 0.5) continue
        const anim = node.animate(
          [{ transform: `translate3d(${dx}px, 0, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
          { duration: 200, easing: 'cubic-bezier(.2,.76,.2,1)' }
        )
        animationsRef.current.set(id, anim)
        anim.onfinish = () => {
          if (animationsRef.current.get(id) === anim) animationsRef.current.delete(id)
        }
        anim.oncancel = () => {
          if (animationsRef.current.get(id) === anim) animationsRef.current.delete(id)
        }
      }
    }

    const focusId = pendingFocusIdRef.current
    if (focusId) {
      pendingFocusIdRef.current = null
      if (focusId === '__add__') {
        addRef.current?.focus({ preventScroll: true })
      } else {
        const target = tabRefs.current.get(focusId)
        if (target && !target.disabled) {
          target.focus({ preventScroll: true })
          target.scrollIntoView({ inline: 'nearest', block: 'nearest' })
        }
      }
    }
  }, [orderSignature, draggingId])

  // Track horizontal overflow for scroll buttons and edge fade masks.
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const sync = () => {
      const max = scroller.scrollWidth - scroller.clientWidth
      if (max <= 1) {
        setOverflow((prev) => (prev.start || prev.end ? { start: false, end: false } : prev))
        return
      }
      const pos = Math.abs(scroller.scrollLeft)
      const start = pos > 2
      const end = max - pos > 2
      setOverflow((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(scroller)
    scroller.addEventListener('scroll', sync, { passive: true })
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', sync)
    }
  }, [orderSignature])

  // Scroll the active tab into view when selection changes.
  useLayoutEffect(() => {
    if (draggingId) return
    const tab = tabRefs.current.get(active)
    const scroller = scrollRef.current
    if (!tab || !scroller || scroller.scrollWidth <= scroller.clientWidth) return
    tab.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: prefersReducedMotion(scroller) ? 'auto' : 'smooth',
    })
  }, [active, draggingId])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
      for (const anim of animationsRef.current.values()) anim.cancel()
      animationsRef.current.clear()
    }
  }, [])

  let tabStop = renderedItems.findIndex((item) => !item.disabled && item.id === focused)
  if (tabStop < 0) tabStop = renderedItems.findIndex((item) => !item.disabled && item.id === active)
  if (tabStop < 0) tabStop = renderedItems.findIndex((item) => !item.disabled)

  function scrollByStep(direction: -1 | 1) {
    const scroller = scrollRef.current
    if (!scroller) return
    const rtl = scroller.matches(':dir(rtl)')
    const delta = direction * (rtl ? -1 : 1) * Math.max(120, Math.round(scroller.clientWidth * 0.6))
    scroller.scrollBy({
      left: delta,
      behavior: prefersReducedMotion(scroller) ? 'auto' : 'smooth',
    })
  }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    const scroller = scrollRef.current
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
    scroller.scrollLeft += event.deltaY
  }

  function closeTab(item: TabBarItem, index: number, shiftFocus: boolean) {
    if (!isClosable(item)) return
    if (shiftFocus) {
      const remaining = items.filter((entry, idx) => idx !== index && !entry.disabled)
      if (remaining.length > 0) {
        const nextIndex = Math.min(index, remaining.length - 1)
        const nextId = remaining[nextIndex].id
        setFocused(nextId)
        pendingFocusIdRef.current = nextId
      } else if (onAdd) {
        pendingFocusIdRef.current = '__add__'
      }
    }
    announce(`Closed ${item.label}`)
    onClose?.(item.id)
  }

  function handleTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, item: TabBarItem, index: number) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey) return
    const scroller = scrollRef.current
    const rtl = Boolean(scroller?.matches(':dir(rtl)'))

    // Alt + ArrowLeft / ArrowRight reorders the focused tab within its pinned/unpinned partition.
    if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      if (!onReorder || item.disabled) return
      event.preventDefault()
      const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
      const [minIdx, maxIdx] = partitionBounds(items, Boolean(item.pinned))
      const targetIdx = index + step
      if (targetIdx < minIdx || targetIdx > maxIdx) {
        respond(itemRefs.current.get(item.id), 'edgeX', step === 1 ? 1 : -1)
        return
      }
      snapshotPositions()
      const next = reorderList(items, index, targetIdx)
      pendingFocusIdRef.current = item.id
      onReorder(next, index, targetIdx)
      announce(`Moved ${item.label} to position ${targetIdx + 1} of ${items.length}`)
      return
    }

    if (event.altKey || event.shiftKey) return

    if ((event.key === 'Delete' || event.key === 'Backspace') && closeOnDelete && isClosable(item)) {
      event.preventDefault()
      closeTab(item, index, true)
      return
    }

    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const enabled = renderedItems
      .map((entry, idx) => (entry.disabled ? -1 : idx))
      .filter((idx) => idx >= 0)
    if (!enabled.length) return
    const pos = enabled.indexOf(index)
    if (pos < 0) return
    event.preventDefault()
    const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
    const nextIdx =
      event.key === 'Home'
        ? enabled[0]
        : event.key === 'End'
          ? enabled[enabled.length - 1]
          : enabled[(pos + step + enabled.length) % enabled.length]
    const nextItem = renderedItems[nextIdx]
    setFocused(nextItem.id)
    setActive(nextItem.id)
    const nextEl = tabRefs.current.get(nextItem.id)
    nextEl?.focus()
    nextEl?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }

  function startPointerDrag(event: ReactPointerEvent<HTMLDivElement>, item: TabBarItem, originIndex: number) {
    if (!onReorder || item.disabled || event.button !== 0 || !event.isPrimary) return
    if (event.target instanceof Element && event.target.closest('.ir-tab-bar-close')) return
    dragCleanupRef.current?.()

    const node = itemRefs.current.get(item.id)
    const scroller = scrollRef.current
    if (!node || !scroller) return

    holdSelection(event.currentTarget)

    const pointerId = event.pointerId
    const startX = event.clientX
    const startScrollLeft = scroller.scrollLeft
    let activeDrag = false
    let working = itemsRef.current.map((entry) => ({ ...entry }))
    let currentIndex = originIndex
    const [minIdx, maxIdx] = partitionBounds(working, Boolean(item.pinned))
    let anchorLeft = node.getBoundingClientRect().left

    const controller = new AbortController()
    const { signal } = controller

    const clearTransform = () => {
      const currentNode = itemRefs.current.get(item.id)
      if (currentNode) {
        currentNode.style.transform = ''
        delete currentNode.dataset.dx
      }
    }

    const teardown = () => {
      controller.abort()
      dragLiveRef.current = null
      clearTransform()
      if (node.hasPointerCapture(pointerId)) {
        try {
          node.releasePointerCapture(pointerId)
        } catch {
          // Capture already released.
        }
      }
      if (dragCleanupRef.current === teardown) dragCleanupRef.current = null
    }
    dragCleanupRef.current = teardown

    const cancel = () => {
      if (activeDrag) snapshotPositions()
      teardown()
      if (!activeDrag) return
      setDraggingId(null)
      setDragOrder(null)
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)
    }

    const finish = () => {
      if (activeDrag) snapshotPositions()
      teardown()
      if (!activeDrag) return
      const moved = currentIndex !== originIndex
      const committed = working
      setDraggingId(null)
      setDragOrder(null)
      if (moved) {
        onReorderRef.current?.(committed, originIndex, currentIndex)
        announce(`Moved ${item.label} to position ${currentIndex + 1} of ${committed.length}`)
      }
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)
    }

    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        const dxTotal = ev.clientX - startX + (scroller.scrollLeft - startScrollLeft)
        if (!activeDrag) {
          if (Math.abs(dxTotal) < DRAG_THRESHOLD) return
          activeDrag = true
          suppressClickRef.current = true
          anchorLeft = node.getBoundingClientRect().left
          dragLiveRef.current = {
            id: item.id,
            anchorLeft,
            startX,
            lastClientX: ev.clientX,
          }
          setActive(item.id)
          setFocused(item.id)
          setDraggingId(item.id)
          setDragOrder(working)
          try {
            node.setPointerCapture(pointerId)
          } catch {
            // Pointer may have lifted before capture.
          }
        } else if (dragLiveRef.current) {
          dragLiveRef.current.lastClientX = ev.clientX
        }

        const currentNode = itemRefs.current.get(item.id)
        if (!currentNode) return
        const rect = currentNode.getBoundingClientRect()
        const naturalLeft = rect.left - (parseFloat(currentNode.dataset.dx ?? '0') || 0)
        const desiredLeft = anchorLeft + (ev.clientX - startX)
        const translateX = desiredLeft - naturalLeft
        currentNode.dataset.dx = String(translateX)
        currentNode.style.transform = `translate3d(${translateX}px, 0, 0)`

        const draggedCenter = desiredLeft + rect.width / 2
        let targetIndex = currentIndex

        for (let i = minIdx; i <= maxIdx; i++) {
          if (i === currentIndex) continue
          const sibling = working[i]
          const siblingNode = itemRefs.current.get(sibling.id)
          if (!siblingNode) continue
          const sibRect = siblingNode.getBoundingClientRect()
          const sibCenter = sibRect.left + sibRect.width / 2
          const rtl = scroller.matches(':dir(rtl)')
          if (i > currentIndex) {
            if ((!rtl && draggedCenter > sibCenter) || (rtl && draggedCenter < sibCenter)) {
              targetIndex = i
            }
          } else if (i < currentIndex) {
            if ((!rtl && draggedCenter < sibCenter) || (rtl && draggedCenter > sibCenter)) {
              targetIndex = i
              break
            }
          }
        }

        if (targetIndex !== currentIndex) {
          snapshotPositions()
          working = reorderList(working, currentIndex, targetIndex)
          currentIndex = targetIndex
          setDragOrder(working)
        }
      },
      { signal }
    )

    window.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        if (activeDrag) finish()
        else teardown()
      },
      { signal }
    )

    window.addEventListener(
      'pointercancel',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        cancel()
      },
      { signal }
    )

    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key !== 'Escape' || !activeDrag) return
        ev.preventDefault()
        ev.stopPropagation()
        cancel()
      },
      { capture: true, signal }
    )

    window.addEventListener(
      'blur',
      () => {
        if (activeDrag) cancel()
        else teardown()
      },
      { signal }
    )
  }

  const canKeyboardClose = Boolean(onClose && closeOnDelete)
  const helpText =
    onReorder && canKeyboardClose
      ? 'Use arrow keys to switch tabs, Alt with arrows to reorder, and Delete to close.'
      : onReorder
        ? 'Use arrow keys to switch tabs and Alt with arrows to reorder.'
        : canKeyboardClose
          ? 'Use arrow keys to switch tabs and Delete to close.'
          : 'Use arrow keys to switch tabs.'

  return (
    <div
      className="iris ir-tab-bar"
      data-dragging={draggingId ? 'true' : undefined}
      data-reorderable={onReorder ? 'true' : undefined}
    >
      <span id={helpId} className="ir-sr">
        {helpText}
      </span>
      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>

      {overflow.start && (
        <button
          type="button"
          tabIndex={-1}
          {...pressFeedback}
          className="ir-tab-bar-scroll-btn"
          aria-label="Scroll tabs backward"
          onClick={() => scrollByStep(-1)}
        >
          <span>
            <ChevronLeft size={14} aria-hidden="true" />
          </span>
        </button>
      )}

      <div
        ref={scrollRef}
        role={renderedItems.length > 0 ? 'tablist' : 'group'}
        aria-label={label}
        aria-orientation={renderedItems.length > 0 ? 'horizontal' : undefined}
        aria-describedby={helpId}
        className="ir-tab-bar-scroll"
        data-overflow-start={overflow.start ? 'true' : undefined}
        data-overflow-end={overflow.end ? 'true' : undefined}
        onWheel={handleWheel}
      >
        {renderedItems.map((item, index) => {
          const isSelected = active === item.id
          const canClose = isClosable(item)
          const isDragging = draggingId === item.id
          const nameParts = [item.label]
          if (item.pinned) nameParts.push('pinned')
          if (item.dirty) nameParts.push('unsaved')
          const accessibleLabel =
            item.pinned || item.dirty ? nameParts.join(', ') : undefined

          return (
            <div
              key={item.id}
              ref={(node) => {
                if (node) itemRefs.current.set(item.id, node)
                else itemRefs.current.delete(item.id)
              }}
              role="presentation"
              className="ir-tab-bar-item"
              data-active={isSelected ? 'true' : undefined}
              data-pinned={item.pinned ? 'true' : undefined}
              data-dirty={item.dirty ? 'true' : undefined}
              data-closable={canClose ? 'true' : undefined}
              data-dragging={isDragging ? 'true' : undefined}
              data-disabled={item.disabled ? 'true' : undefined}
              onPointerDown={(event) => startPointerDrag(event, item, index)}
              onMouseDown={(event) => {
                if (event.button === 1 && canClose) event.preventDefault()
              }}
              onAuxClick={(event) => {
                if (event.button === 1 && canClose) {
                  event.preventDefault()
                  closeTab(item, index, false)
                }
              }}
            >
              <button
                ref={(node) => {
                  if (node) tabRefs.current.set(item.id, node)
                  else tabRefs.current.delete(item.id)
                }}
                type="button"
                role="tab"
                {...(item.disabled ? {} : pressFeedback)}
                className="ir-tab-bar-tab"
                disabled={item.disabled}
                tabIndex={index === tabStop ? 0 : -1}
                aria-selected={isSelected}
                aria-label={accessibleLabel}
                title={item.label}
                onFocus={() => setFocused(item.id)}
                onClick={() => {
                  if (suppressClickRef.current || item.disabled) return
                  setActive(item.id)
                }}
                onKeyDown={(event) => handleTabKeyDown(event, item, index)}
              >
                <span className="ir-tab-bar-tab-inner">
                  {item.icon ? (
                    <span className="ir-tab-bar-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                  ) : item.pinned ? (
                    <span className="ir-tab-bar-icon" aria-hidden="true">
                      <Pin size={13} />
                    </span>
                  ) : null}
                  {!item.pinned && <span className="ir-tab-bar-label">{item.label}</span>}
                </span>
              </button>

              {item.dirty && (
                <span className="ir-tab-bar-dirty" aria-hidden="true" />
              )}

              {canClose && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  {...pressFeedback}
                  className="ir-tab-bar-close"
                  title={`Close ${item.label}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    event.stopPropagation()
                    const hadFocus = Boolean(
                      itemRefs.current.get(item.id)?.contains(document.activeElement)
                    )
                    closeTab(item, index, hadFocus)
                  }}
                >
                  <span>
                    <X size={13} aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>
          )
        })}
      </div>

      {overflow.end && (
        <button
          type="button"
          tabIndex={-1}
          {...pressFeedback}
          className="ir-tab-bar-scroll-btn"
          aria-label="Scroll tabs forward"
          onClick={() => scrollByStep(1)}
        >
          <span>
            <ChevronRight size={14} aria-hidden="true" />
          </span>
        </button>
      )}

      {onAdd && (
        <button
          ref={addRef}
          type="button"
          {...pressFeedback}
          className="ir-tab-bar-add"
          aria-label={addLabel}
          title={addLabel}
          onClick={onAdd}
        >
          <span>
            <Plus size={15} aria-hidden="true" />
          </span>
        </button>
      )}

      {trailing && <div className="ir-tab-bar-trailing">{trailing}</div>}
    </div>
  )
}
