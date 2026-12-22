import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Pin from 'lucide-react/icons/pin'
import Plus from 'lucide-react/icons/plus'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, holdSelection, useValue, type ValueProps } from './shared'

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

function partitionBounds(items: readonly TabBarItem[], originIndex: number): [number, number] {
  const pinned = Boolean(items[originIndex]?.pinned)
  let first = originIndex
  let last = originIndex
  while (first > 0 && Boolean(items[first - 1].pinned) === pinned) first -= 1
  while (last < items.length - 1 && Boolean(items[last + 1].pinned) === pinned) last += 1
  return [first, last]
}

function scrollChildIntoView(scroller: HTMLElement, target: HTMLElement, smooth: boolean) {
  if (scroller.scrollWidth <= scroller.clientWidth) return
  const sRect = scroller.getBoundingClientRect()
  const tRect = target.getBoundingClientRect()
  const pad = 4
  let delta = 0
  if (tRect.left < sRect.left + pad) {
    delta = tRect.left - (sRect.left + pad)
  } else if (tRect.right > sRect.right - pad) {
    delta = tRect.right - (sRect.right - pad)
  }
  if (Math.abs(delta) < 1) return
  scroller.scrollBy({
    left: delta,
    behavior: smooth && !prefersReducedMotion(scroller) ? 'smooth' : 'auto',
  })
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
  const suppressClickTimerRef = useRef(0)
  const lastAnnouncementRef = useRef('')
  const overflowRef = useRef({ start: false, end: false })
  const hasMountedRef = useRef(false)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const dragLiveRef = useRef<{
    id: string
    translateX: number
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

  function snapshotPositions(skipId?: string) {
    if (prefersReducedMotion(scrollRef.current)) {
      prevLeftsRef.current = null
      return
    }
    const map = new Map<string, number>()
    for (const [id, node] of itemRefs.current) {
      if (id === skipId) continue
      map.set(id, node.getBoundingClientRect().left)
    }
    prevLeftsRef.current = map
  }

  // FLIP-animate sibling tabs on reorder (read all positions first, then write
  // transforms/animations), keep the dragged tab pinned under the pointer across
  // DOM slot swaps, and restore pending focus after close/reorder.
  useLayoutEffect(() => {
    const prev = prevLeftsRef.current
    prevLeftsRef.current = null
    const deltas: Array<{ id: string; node: HTMLDivElement; dx: number }> = []

    if (prev && !prefersReducedMotion(scrollRef.current)) {
      for (const [id] of itemRefs.current) {
        if (id === draggingId) continue
        const existing = animationsRef.current.get(id)
        if (existing) {
          existing.cancel()
          animationsRef.current.delete(id)
        }
      }
      for (const [id, node] of itemRefs.current) {
        if (id === draggingId) continue
        const before = prev.get(id)
        if (before === undefined) continue
        const after = node.getBoundingClientRect().left
        const dx = before - after
        if (Math.abs(dx) >= 0.5) deltas.push({ id, node, dx })
      }
    }

    const live = dragLiveRef.current
    if (live && draggingId === live.id) {
      const node = itemRefs.current.get(live.id)
      if (node) {
        node.style.transform = `translate3d(${live.translateX}px, 0, 0)`
      }
    }

    for (const { id, node, dx } of deltas) {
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

    const focusId = pendingFocusIdRef.current
    if (focusId) {
      pendingFocusIdRef.current = null
      if (focusId === '__add__') {
        addRef.current?.focus({ preventScroll: true })
      } else {
        const target = tabRefs.current.get(focusId)
        const scroller = scrollRef.current
        if (target && !target.disabled) {
          target.focus({ preventScroll: true })
          if (scroller) scrollChildIntoView(scroller, target, false)
        }
      }
    }
  }, [orderSignature, draggingId])

  // Track horizontal overflow for scroll buttons and edge fade masks (rAF-coalesced),
  // and map vertical wheel events onto horizontal scrolling when overflowing.
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    let maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
    let rafId = 0

    const updateFlags = () => {
      rafId = 0
      if (maxScroll <= 1) {
        if (overflowRef.current.start || overflowRef.current.end) {
          overflowRef.current = { start: false, end: false }
          setOverflow({ start: false, end: false })
        }
        return
      }
      const pos = Math.abs(scroller.scrollLeft)
      const start = pos > 2
      const end = maxScroll - pos > 2
      if (overflowRef.current.start !== start || overflowRef.current.end !== end) {
        overflowRef.current = { start, end }
        setOverflow({ start, end })
      }
    }

    const measureAndSync = () => {
      maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
      updateFlags()
    }

    const onScroll = () => {
      if (rafId === 0) rafId = window.requestAnimationFrame(updateFlags)
    }

    const onWheel = (event: WheelEvent) => {
      if (maxScroll <= 1) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      const before = scroller.scrollLeft
      scroller.scrollLeft += event.deltaY
      if (scroller.scrollLeft !== before) event.preventDefault()
    }

    measureAndSync()
    const observer = new ResizeObserver(measureAndSync)
    observer.observe(scroller)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('wheel', onWheel)
    }
  }, [orderSignature])

  // Scroll the active tab into view inside the tab strip without scrolling the page.
  useLayoutEffect(() => {
    if (draggingId) return
    const smooth = hasMountedRef.current
    hasMountedRef.current = true
    const tab = tabRefs.current.get(active)
    const scroller = scrollRef.current
    if (!tab || !scroller) return
    scrollChildIntoView(scroller, tab, smooth)
  }, [active, draggingId])

  useEffect(() => {
    return () => {
      window.clearTimeout(suppressClickTimerRef.current)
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

  function closeTab(item: TabBarItem, index: number, shiftFocus: boolean) {
    if (!isClosable(item)) return
    let fallbackId: string | null = null
    for (let i = index + 1; i < items.length; i++) {
      if (!items[i].disabled) {
        fallbackId = items[i].id
        break
      }
    }
    if (!fallbackId) {
      for (let i = index - 1; i >= 0; i--) {
        if (!items[i].disabled) {
          fallbackId = items[i].id
          break
        }
      }
    }
    if (valueProps.value === undefined && item.id === active) {
      setActive(fallbackId ?? '')
    }
    if (shiftFocus) {
      if (fallbackId) {
        setFocused(fallbackId)
        pendingFocusIdRef.current = fallbackId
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
      const [minIdx, maxIdx] = partitionBounds(items, index)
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
    if (nextEl) {
      nextEl.focus({ preventScroll: true })
      if (scroller) scrollChildIntoView(scroller, nextEl, false)
    }
  }

  function startPointerDrag(event: ReactPointerEvent<HTMLDivElement>, item: TabBarItem, originIndex: number) {
    if (!onReorder || item.disabled || event.button !== 0 || !event.isPrimary) return
    if (event.target instanceof Element && event.target.closest('.ir-tab-bar-close')) return
    dragCleanupRef.current?.()
    suppressClickRef.current = false
    window.clearTimeout(suppressClickTimerRef.current)

    const node = itemRefs.current.get(item.id)
    const scroller = scrollRef.current
    if (!node || !scroller) return

    const releaseSelection = holdSelection(event.currentTarget)

    const pointerId = event.pointerId
    const startX = event.clientX
    const startScrollLeft = scroller.scrollLeft
    let latestClientX = startX
    let activeDrag = false
    let rafId = 0
    let working = itemsRef.current.map((entry) => ({ ...entry }))
    let currentIndex = originIndex
    const [minIdx, maxIdx] = partitionBounds(working, originIndex)

    // Geometry cached once when the drag crosses threshold (no layout reads per frame).
    let rtl = false
    let gap = 2
    let draggedWidth = 0
    let partitionOrigin = 0
    let partitionMaxRight = 0
    let minDragLeft = 0
    let maxDragLeft = 0
    let anchorContentLeft = 0
    const widths = new Map<string, number>()

    const computeSlots = (order: readonly TabBarItem[]) => {
      const lefts: number[] = []
      const centers: number[] = []
      if (!rtl) {
        let cursor = partitionOrigin
        for (let i = minIdx; i <= maxIdx; i++) {
          const w = widths.get(order[i].id) ?? 0
          lefts[i] = cursor
          centers[i] = cursor + w / 2
          cursor += w + gap
        }
      } else {
        let cursor = partitionMaxRight
        for (let i = minIdx; i <= maxIdx; i++) {
          const w = widths.get(order[i].id) ?? 0
          lefts[i] = cursor - w
          centers[i] = cursor - w / 2
          cursor -= w + gap
        }
      }
      return { lefts, centers }
    }

    const controller = new AbortController()
    const { signal } = controller

    const clearTransform = () => {
      const currentNode = itemRefs.current.get(item.id)
      if (currentNode) {
        currentNode.style.transform = ''
      }
    }

    const teardown = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      controller.abort()
      releaseSelection()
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

    const scheduleSuppressReset = () => {
      window.clearTimeout(suppressClickTimerRef.current)
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)
    }

    const applyFrame = () => {
      rafId = 0
      if (!activeDrag) return
      const currentNode = itemRefs.current.get(item.id)
      if (!currentNode) return

      const rawDesiredLeft =
        anchorContentLeft + (latestClientX - startX) + (scroller.scrollLeft - startScrollLeft)
      const desiredLeft = clamp(rawDesiredLeft, minDragLeft, maxDragLeft)
      const desiredRight = desiredLeft + draggedWidth

      let { lefts, centers } = computeSlots(working)
      const hysteresis = Math.max(gap, 2) / 2
      let swapped = false

      while (true) {
        let nextIndex = currentIndex
        if (!rtl) {
          if (currentIndex < maxIdx && desiredRight > centers[currentIndex + 1] + hysteresis) {
            nextIndex = currentIndex + 1
          } else if (currentIndex > minIdx && desiredLeft < centers[currentIndex - 1] - hysteresis) {
            nextIndex = currentIndex - 1
          }
        } else {
          if (currentIndex < maxIdx && desiredLeft < centers[currentIndex + 1] - hysteresis) {
            nextIndex = currentIndex + 1
          } else if (currentIndex > minIdx && desiredRight > centers[currentIndex - 1] + hysteresis) {
            nextIndex = currentIndex - 1
          }
        }
        if (nextIndex === currentIndex) break
        if (!swapped) {
          snapshotPositions(item.id)
          swapped = true
        }
        working = reorderList(working, currentIndex, nextIndex)
        currentIndex = nextIndex
        ;({ lefts, centers } = computeSlots(working))
      }

      const translateX = desiredLeft - lefts[currentIndex]
      dragLiveRef.current = { id: item.id, translateX }
      if (swapped) {
        setDragOrder(working)
      } else {
        currentNode.style.transform = `translate3d(${translateX}px, 0, 0)`
      }
    }

    const cancel = () => {
      if (activeDrag) snapshotPositions()
      teardown()
      if (!activeDrag) return
      setDraggingId(null)
      setDragOrder(null)
      scheduleSuppressReset()
    }

    const finish = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
        applyFrame()
      }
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
      scheduleSuppressReset()
    }

    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        latestClientX = ev.clientX
        if (!activeDrag) {
          const dxTotal = latestClientX - startX + (scroller.scrollLeft - startScrollLeft)
          if (Math.abs(dxTotal) < DRAG_THRESHOLD) return

          // Single read pass before any DOM writes.
          rtl = scroller.matches(':dir(rtl)')
          const scrollerRect = scroller.getBoundingClientRect()
          const scrollNow = scroller.scrollLeft
          gap = parseFloat(getComputedStyle(scroller).columnGap) || 2
          widths.clear()
          let totalW = 0
          for (let i = minIdx; i <= maxIdx; i++) {
            const entry = working[i]
            const el = itemRefs.current.get(entry.id)
            const w = el ? el.getBoundingClientRect().width : 0
            widths.set(entry.id, w)
            totalW += w
          }
          totalW += gap * Math.max(0, maxIdx - minIdx)
          const firstEl = itemRefs.current.get(working[minIdx].id)
          const firstRect = firstEl?.getBoundingClientRect()
          if (!firstRect) return
          if (!rtl) {
            partitionOrigin = firstRect.left - scrollerRect.left + scrollNow
            partitionMaxRight = partitionOrigin + totalW
          } else {
            partitionMaxRight = firstRect.right - scrollerRect.left + scrollNow
            partitionOrigin = partitionMaxRight - totalW
          }
          draggedWidth = widths.get(item.id) ?? 0
          minDragLeft = partitionOrigin
          maxDragLeft = Math.max(partitionOrigin, partitionMaxRight - draggedWidth)
          const { lefts } = computeSlots(working)
          anchorContentLeft = lefts[originIndex]

          activeDrag = true
          suppressClickRef.current = true
          setActive(item.id)
          setFocused(item.id)
          setDraggingId(item.id)
          setDragOrder(working)
          try {
            node.setPointerCapture(pointerId)
          } catch {
            // Pointer may have lifted before capture.
          }
          applyFrame()
          return
        }

        if (rafId === 0) {
          rafId = window.requestAnimationFrame(applyFrame)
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
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false
                    return
                  }
                  if (item.disabled) return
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
