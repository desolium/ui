import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import * as D from 'radix-ui/dialog'
import X from 'lucide-react/icons/x'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { clamp, holdSelection } from './shared'

const DEFAULT_SNAP_POINTS = [0.4, 0.72, 0.92] as const
const DRAG_THRESHOLD = 3

export interface SheetProps {
  /** Optional button or control that opens the sheet. Omit for controlled use. */
  trigger?: ReactElement
  /** Visible heading for the sheet. */
  title: string
  /** Optional context announced on entry. Leave it out when the title says enough. */
  description?: string
  /** Scrollable body content rendered inside the sheet. */
  children: ReactNode
  /** Controlled open state. */
  open?: boolean
  /** Initial open state when uncontrolled. Defaults to `false`. */
  defaultOpen?: boolean
  /** Called when the sheet opens or closes. */
  onOpenChange?: (open: boolean) => void
  /**
   * Ordered viewport height fractions between 0.15 and 0.96 that the sheet snaps to.
   * Defaults to `[0.4, 0.72, 0.92]`.
   */
  snapPoints?: readonly number[]
  /** Controlled active index into `snapPoints`. */
  snapIndex?: number
  /** Initial snap index when uncontrolled. Defaults to `0`. */
  defaultSnapIndex?: number
  /** Called when the active snap point changes. */
  onSnapIndexChange?: (index: number) => void
  /** Allow dismissing by swiping down past the lowest detent or clicking the backdrop. Defaults to `true`. */
  dismissible?: boolean
  /** Optional footer pinned below the scrolling body. */
  footer?: ReactNode
}

function normalizeSnapPoints(input?: readonly number[]): readonly number[] {
  if (!input || input.length === 0) return DEFAULT_SNAP_POINTS
  const sorted = input
    .filter((n) => Number.isFinite(n))
    .map((n) => clamp(n, 0.15, 0.96))
    .sort((a, b) => a - b)
  const unique: number[] = []
  for (const point of sorted) {
    if (unique.length === 0 || Math.abs(point - unique[unique.length - 1]) >= 0.005) {
      unique.push(point)
    }
  }
  return unique.length > 0 ? unique : DEFAULT_SNAP_POINTS
}

function clampSnapIndex(index: number, count: number) {
  if (count <= 0 || !Number.isFinite(index)) return 0
  return clamp(Math.trunc(index), 0, count - 1)
}

function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}

function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) event.preventDefault()
}

function clearSearchFirst(event: KeyboardEvent) {
  const field = event.target
  if (event.defaultPrevented || !(field instanceof HTMLInputElement) || !field.value) return
  const clear = field.closest('.ir-search')?.querySelector<HTMLButtonElement>('button.ir-close')
  if (clear) {
    event.preventDefault()
    clear.click()
  }
}

export function Sheet({
  trigger,
  title,
  description,
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  snapPoints,
  snapIndex,
  defaultSnapIndex = 0,
  onSnapIndexChange,
  dismissible = true,
  footer,
}: SheetProps) {
  const points = useMemo(() => normalizeSnapPoints(snapPoints), [snapPoints])
  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const [localSnap, setLocalSnap] = useState(() => clampSnapIndex(defaultSnapIndex, points.length))
  const [dragging, setDragging] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const isOpen = open ?? localOpen
  const activeSnap = clampSnapIndex(snapIndex ?? localSnap, points.length)
  const currentRatio = points[activeSnap]

  const sheetRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const suppressHandleClickRef = useRef(false)
  const prevOpenRef = useRef(isOpen)
  const lastAnnouncementRef = useRef('')

  const activeSnapRef = useRef(activeSnap)
  activeSnapRef.current = activeSnap
  const pointsRef = useRef(points)
  pointsRef.current = points
  const dismissibleRef = useRef(dismissible)
  dismissibleRef.current = dismissible

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  function changeOpen(next: boolean) {
    if (open === undefined) setLocalOpen(next)
    onOpenChange?.(next)
  }

  function changeSnap(nextIndex: number) {
    const clamped = clampSnapIndex(nextIndex, pointsRef.current.length)
    if (clamped !== activeSnapRef.current) {
      if (snapIndex === undefined) setLocalSnap(clamped)
      onSnapIndexChange?.(clamped)
    }
    const pct = Math.round(pointsRef.current[clamped] * 100)
    announce(`Sheet height ${pct}%`)
  }

  // Reset to defaultSnapIndex whenever an uncontrolled sheet re-opens.
  useEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = isOpen
    if (!wasOpen && isOpen && snapIndex === undefined) {
      setLocalSnap(clampSnapIndex(defaultSnapIndex, points.length))
    }
    if (!isOpen) {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
      setDragging(false)
    }
  }, [isOpen, snapIndex, defaultSnapIndex, points.length])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  function startDrag(event: ReactPointerEvent<HTMLElement>, fromHandle: boolean) {
    if (event.button !== 0 || !event.isPrimary) return
    if (!fromHandle && event.target instanceof Element) {
      if (event.target.closest('button, a, input, textarea, select, [role="slider"]')) return
    }
    const sheet = sheetRef.current
    if (!sheet) return

    dragCleanupRef.current?.()
    holdSelection(event.currentTarget)
    if (fromHandle) {
      const handleEl = event.currentTarget.querySelector('.ir-sheet-handle') ?? event.currentTarget
      fromPointer(handleEl)
    }
    if (!sheet.hasAttribute('data-interacting')) sheet.dataset.interacting = ''

    const target = event.currentTarget
    const pointerId = event.pointerId
    const startY = event.clientY
    const startHeight = sheet.getBoundingClientRect().height
    const vh = Math.max(240, window.innerHeight)
    const snapList = pointsRef.current
    const minPx = snapList[0] * vh
    const maxPx = snapList[snapList.length - 1] * vh
    const samples: { y: number; t: number }[] = [{ y: startY, t: performance.now() }]

    let activeDrag = false
    let latestDesired = startHeight
    let latestBelow = 0

    const controller = new AbortController()
    const { signal } = controller

    const clearInline = (animateBack: boolean, nextRatio?: number) => {
      const node = sheetRef.current
      const backdrop = backdropRef.current
      if (node && animateBack) {
        delete node.dataset.dragging
        if (backdrop) delete backdrop.dataset.dragging
        void node.offsetHeight
        if (nextRatio !== undefined) {
          node.style.setProperty('--ir-sheet-snap', String(nextRatio))
        }
      }
      if (node) {
        node.style.height = ''
        node.style.transform = ''
      }
      if (backdrop) {
        backdrop.style.opacity = ''
      }
    }

    const teardown = (animateBack = false, nextRatio?: number) => {
      controller.abort()
      clearInline(animateBack, nextRatio)
      if (target.hasPointerCapture(pointerId)) {
        try {
          target.releasePointerCapture(pointerId)
        } catch {
          // Capture already released.
        }
      }
      if (dragCleanupRef.current === teardown) dragCleanupRef.current = null
    }
    dragCleanupRef.current = teardown

    const cancel = () => {
      teardown(activeDrag)
      if (!activeDrag) return
      setDragging(false)
      window.setTimeout(() => {
        suppressHandleClickRef.current = false
      }, 0)
    }

    const computeVelocity = () => {
      const now = performance.now()
      while (samples.length > 2 && now - samples[0].t > 100) {
        samples.shift()
      }
      const first = samples[0]
      const last = samples[samples.length - 1]
      const dt = last.t - first.t
      if (dt < 4) return 0
      return (last.y - first.y) / dt
    }

    const finish = (endClientY: number) => {
      const vy = computeVelocity()
      const totalDy = endClientY - startY
      const desired = latestDesired
      const below = latestBelow
      const canDismiss = dismissibleRef.current
      const dismissDistance = Math.min(120, minPx * 0.35)
      const flickDown =
        vy > 0.65 && (below > 20 || (activeSnapRef.current === 0 && totalDy > 44))
      const shouldDismiss = canDismiss && (below > dismissDistance || flickDown)

      if (!activeDrag) {
        teardown(false)
        return
      }

      if (shouldDismiss) {
        teardown(false)
        setDragging(false)
        window.setTimeout(() => {
          suppressHandleClickRef.current = false
        }, 0)
        changeOpen(false)
        return
      }

      const projected = clamp(desired - vy * 140, minPx, maxPx)
      let best = 0
      let bestDist = Infinity
      for (let i = 0; i < snapList.length; i++) {
        const dist = Math.abs(snapList[i] * vh - projected)
        if (dist < bestDist) {
          bestDist = dist
          best = i
        }
      }

      teardown(true, snapList[best])
      setDragging(false)
      window.setTimeout(() => {
        suppressHandleClickRef.current = false
      }, 0)

      changeSnap(best)

      const node = sheetRef.current
      if (desired > maxPx + 10 && best === snapList.length - 1) {
        respond(node, 'edgeY', -1)
      } else if (!canDismiss && desired < minPx - 10 && best === 0) {
        respond(node, 'edgeY', 1)
      }
    }

    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        const dy = ev.clientY - startY
        if (!activeDrag) {
          if (Math.abs(dy) < DRAG_THRESHOLD) return
          activeDrag = true
          if (fromHandle) suppressHandleClickRef.current = true
          setDragging(true)
          try {
            target.setPointerCapture(pointerId)
          } catch {
            // Pointer may have lifted before capture.
          }
        }

        const now = performance.now()
        samples.push({ y: ev.clientY, t: now })
        while (samples.length > 8 && now - samples[0].t > 120) {
          samples.shift()
        }

        const node = sheetRef.current
        if (!node) return

        const desired = startHeight - dy
        latestDesired = desired

        if (desired >= minPx) {
          latestBelow = 0
          const heightPx =
            desired > maxPx
              ? Math.min(vh - 16, maxPx + Math.min(28, (desired - maxPx) * 0.22))
              : desired
          node.style.height = `${Math.round(heightPx)}px`
          node.style.transform = ''
          if (backdropRef.current) backdropRef.current.style.opacity = ''
        } else {
          const below = minPx - desired
          latestBelow = below
          node.style.height = `${Math.round(minPx)}px`
          if (dismissibleRef.current) {
            node.style.transform = `translate3d(0, ${Math.round(below)}px, 0)`
            if (backdropRef.current) {
              const fade = clamp(1 - (below / Math.max(120, minPx)) * 0.85, 0.15, 1)
              backdropRef.current.style.opacity = fade.toFixed(3)
            }
          } else {
            const resist = Math.min(24, below * 0.22)
            node.style.transform = `translate3d(0, ${Math.round(resist)}px, 0)`
          }
        }
      },
      { signal }
    )

    window.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        if (activeDrag) finish(ev.clientY)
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

  function stepSnap(delta: 1 | -1) {
    const next = activeSnap + delta
    if (next < 0 || next >= points.length) {
      respond(sheetRef.current, 'edgeY', delta > 0 ? -1 : 1)
      return
    }
    changeSnap(next)
  }

  function cycleSnap() {
    if (points.length < 2) return
    changeSnap((activeSnap + 1) % points.length)
  }

  function handleGripKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (points.length < 2) return
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight' || event.key === 'PageUp') {
      event.preventDefault()
      stepSnap(1)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'PageDown') {
      event.preventDefault()
      stepSnap(-1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      if (activeSnap === 0) respond(sheetRef.current, 'edgeY', 1)
      else changeSnap(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      if (activeSnap === points.length - 1) respond(sheetRef.current, 'edgeY', -1)
      else changeSnap(points.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      cycleSnap()
    }
  }

  const pct = Math.round(currentRatio * 100)
  const minPct = Math.round(points[0] * 100)
  const maxPct = Math.round(points[points.length - 1] * 100)

  const sheetStyle = {
    '--ir-sheet-snap': String(currentRatio),
  } as CSSProperties

  return (
    <D.Root open={isOpen} onOpenChange={changeOpen}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay
          ref={backdropRef}
          className="iris ir-backdrop ir-sheet-backdrop"
          data-dragging={dragging ? 'true' : undefined}
        />
        <D.Content
          ref={sheetRef}
          style={sheetStyle}
          className="iris ir-sheet"
          data-dragging={dragging ? 'true' : undefined}
          data-dismissible={dismissible ? 'true' : undefined}
          {...(description ? {} : { 'aria-describedby': undefined })}
          onPointerDownCapture={finishEntry}
          onKeyDownCapture={finishEntry}
          onInputCapture={finishEntry}
          onEscapeKeyDown={clearSearchFirst}
          onPointerDownOutside={(event) => {
            if (!dismissible) event.preventDefault()
          }}
          onInteractOutside={(event) => {
            if (!dismissible) event.preventDefault()
          }}
          onCloseAutoFocus={preserveNewFocus}
        >
          <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
            {announcement}
          </span>

          <div
            className="ir-sheet-handle-bar"
            onPointerDown={(event) => startDrag(event, true)}
          >
            {points.length > 1 ? (
              <div
                role="slider"
                tabIndex={0}
                className="ir-sheet-handle"
                aria-label="Sheet height"
                aria-orientation="vertical"
                aria-valuemin={minPct}
                aria-valuemax={maxPct}
                aria-valuenow={pct}
                aria-valuetext={`${pct}% height, detent ${activeSnap + 1} of ${points.length}`}
                onKeyDown={handleGripKeyDown}
                onClick={() => {
                  if (suppressHandleClickRef.current) return
                  cycleSnap()
                }}
              >
                <span className="ir-sheet-pill" aria-hidden="true" />
              </div>
            ) : (
              <div className="ir-sheet-handle ir-sheet-handle-static" aria-hidden="true">
                <span className="ir-sheet-pill" />
              </div>
            )}
          </div>

          <div
            className="ir-sheet-header"
            onPointerDown={(event) => startDrag(event, false)}
          >
            <div className="ir-sheet-heading">
              <D.Title className="ir-sheet-title">{title}</D.Title>
              {description && <D.Description className="ir-sheet-description">{description}</D.Description>}
            </div>
            <D.Close {...pressFeedback} className="ir-close" aria-label="Close sheet">
              <X size={17} aria-hidden="true" />
            </D.Close>
          </div>

          <div className="ir-sheet-body">{children}</div>

          {footer !== undefined && <div className="ir-sheet-footer">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
