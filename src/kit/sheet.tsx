import {
  useEffect,
  useLayoutEffect,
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
import { ModalBackdropFade } from './backdrop'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { clamp, holdSelection } from './shared'

const DEFAULT_SNAP_POINTS = [0.4, 0.72, 0.92] as const
const DRAG_THRESHOLD = 3
const MIN_SHEET_PX = 140
const SHEET_EASE = 'cubic-bezier(.2,.76,.2,1)'

interface SheetSnapAnimation {
  sheet?: Animation
  footer?: Animation
  backdrop?: Animation
}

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

function readScopedAttr(el: Element | null | undefined, attr: string) {
  if (!el) return null
  const host = el.closest(`[${attr}]`)
  const doc = el.ownerDocument
  if (!host || host === doc.documentElement || host === doc.body) return null
  return host.getAttribute(attr)
}

function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const doc = target.ownerDocument
  const origin = source?.isConnected ? source : doc.activeElement
  if (origin && target.contains(origin)) return
  const theme = readScopedAttr(origin, 'data-theme')
  const motion = readScopedAttr(origin, 'data-motion')
  if (theme) target.setAttribute('data-theme', theme)
  else target.removeAttribute('data-theme')
  if (motion) target.setAttribute('data-motion', motion)
  else target.removeAttribute('data-motion')
}

function prefersReducedMotion(node: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (node?.closest('[data-motion="reduced"]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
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

function snapHeightPx(ratio: number, vh: number) {
  const cap = Math.max(MIN_SHEET_PX, vh - 16)
  return clamp(ratio * vh, Math.min(MIN_SHEET_PX, cap), cap)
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
  if (event.isComposing) {
    event.preventDefault()
    return
  }
  const field = event.target
  if (event.defaultPrevented || !(field instanceof HTMLInputElement) || !field.value) return
  const clear = field.closest('.ir-search')?.querySelector<HTMLButtonElement>('button.ir-close')
  if (clear && !clear.disabled) {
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

  const triggerRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const dismissDimRef = useRef('')
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const snapAnimRef = useRef<SheetSnapAnimation | null>(null)
  const suppressHandleClickRef = useRef(false)
  const suppressTimerRef = useRef<number>(0)
  const prevOpenRef = useRef(isOpen)
  const prevRatioRef = useRef<number | null>(null)
  const skipSnapAnimRef = useRef(false)
  const lastAnnouncementRef = useRef('')

  const openRef = useRef(open)
  openRef.current = open
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange
  const snapIndexRef = useRef(snapIndex)
  snapIndexRef.current = snapIndex
  const onSnapIndexChangeRef = useRef(onSnapIndexChange)
  onSnapIndexChangeRef.current = onSnapIndexChange
  const defaultSnapIndexRef = useRef(defaultSnapIndex)
  defaultSnapIndexRef.current = defaultSnapIndex
  const activeSnapRef = useRef(activeSnap)
  activeSnapRef.current = activeSnap
  const pointsRef = useRef(points)
  pointsRef.current = points
  const dismissibleRef = useRef(dismissible)
  dismissibleRef.current = dismissible
  if (isOpen) dismissDimRef.current = ''

  function clearInlineStyles() {
    const node = sheetRef.current
    const footerNode = footerRef.current
    const backdrop = backdropRef.current
    if (node) {
      node.style.height = ''
      node.style.transform = ''
    }
    if (footerNode) {
      footerNode.style.transform = ''
    }
    if (backdrop) {
      backdrop.style.opacity = ''
    }
  }

  function cancelSnapAnim(resetStyles: boolean) {
    const running = snapAnimRef.current
    snapAnimRef.current = null
    if (running) {
      running.sheet?.cancel()
      running.footer?.cancel()
      running.backdrop?.cancel()
    }
    if (resetStyles) clearInlineStyles()
  }

  function animateSnapTransform(
    holdHeight: number,
    fromSheetY: number,
    toSheetY: number,
    fromFooterY: number,
    toFooterY: number,
    fromBackdropOpacity?: string
  ) {
    const node = sheetRef.current
    const footerNode = footerRef.current
    const backdrop = backdropRef.current
    cancelSnapAnim(false)
    if (!node) return

    const noTravel =
      Math.abs(toSheetY - fromSheetY) < 1 &&
      Math.abs(toFooterY - fromFooterY) < 1 &&
      !fromBackdropOpacity
    if (prefersReducedMotion(node) || typeof node.animate !== 'function' || noTravel) {
      clearInlineStyles()
      return
    }

    node.dataset.interacting = ''
    node.style.height = `${Math.round(holdHeight)}px`
    node.style.transform = ''
    if (footerNode) footerNode.style.transform = ''
    if (backdrop) backdrop.style.opacity = ''

    const opts: KeyframeAnimationOptions = { duration: 200, easing: SHEET_EASE, fill: 'forwards' }
    const sheetAnim = node.animate(
      [
        { transform: `translate3d(0, ${Math.round(fromSheetY)}px, 0)` },
        { transform: `translate3d(0, ${Math.round(toSheetY)}px, 0)` },
      ],
      opts
    )
    const footerAnim = footerNode
      ? footerNode.animate(
          [
            { transform: `translate3d(0, ${Math.round(fromFooterY)}px, 0)` },
            { transform: `translate3d(0, ${Math.round(toFooterY)}px, 0)` },
          ],
          opts
        )
      : undefined
    const backdropAnim =
      backdrop && fromBackdropOpacity
        ? backdrop.animate([{ opacity: Number(fromBackdropOpacity) }, { opacity: 1 }], {
            duration: 200,
            easing: SHEET_EASE,
          })
        : undefined

    const record: SheetSnapAnimation = { sheet: sheetAnim, footer: footerAnim, backdrop: backdropAnim }
    snapAnimRef.current = record

    sheetAnim.onfinish = () => {
      if (snapAnimRef.current !== record) return
      snapAnimRef.current = null
      clearInlineStyles()
      sheetAnim.cancel()
      footerAnim?.cancel()
      backdropAnim?.cancel()
    }
  }

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  function changeOpen(next: boolean) {
    if (next && !isOpen && snapIndexRef.current === undefined) {
      setLocalSnap(clampSnapIndex(defaultSnapIndexRef.current, pointsRef.current.length))
    }
    if (openRef.current === undefined) setLocalOpen(next)
    onOpenChangeRef.current?.(next)
  }

  function changeSnap(nextIndex: number) {
    const clamped = clampSnapIndex(nextIndex, pointsRef.current.length)
    if (clamped !== activeSnapRef.current) {
      if (snapIndexRef.current === undefined) setLocalSnap(clamped)
      onSnapIndexChangeRef.current?.(clamped)
    }
    const pct = Math.round(pointsRef.current[clamped] * 100)
    announce(`Sheet height ${pct}%`)
  }

  // Reset to defaultSnapIndex before paint whenever an uncontrolled sheet re-opens.
  useLayoutEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = isOpen
    if (!wasOpen && isOpen && snapIndex === undefined) {
      setLocalSnap(clampSnapIndex(defaultSnapIndex, points.length))
    }
    if (!isOpen) {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
      cancelSnapAnim(true)
      prevRatioRef.current = null
      skipSnapAnimRef.current = false
      setDragging(false)
    }
  }, [isOpen, snapIndex, defaultSnapIndex, points.length])

  // Animate non-drag snap detent changes using compositor-only transform FLIP.
  useLayoutEffect(() => {
    if (!isOpen) return
    const prevRatio = prevRatioRef.current
    prevRatioRef.current = currentRatio
    if (prevRatio === null) return
    if (skipSnapAnimRef.current) {
      skipSnapAnimRef.current = false
      return
    }
    if (prevRatio === currentRatio) return

    const node = sheetRef.current
    if (!node) return
    const vh = Math.max(240, window.innerHeight)
    const toH = snapHeightPx(currentRatio, vh)
    let fromH = snapHeightPx(prevRatio, vh)
    if (snapAnimRef.current) {
      const rect = node.getBoundingClientRect()
      fromH = clamp(vh - rect.top, MIN_SHEET_PX, Math.max(MIN_SHEET_PX, vh - 16))
    }
    const holdH = Math.max(fromH, toH)
    const fromOffset = holdH - fromH
    const toOffset = holdH - toH
    animateSnapTransform(holdH, fromOffset, toOffset, -fromOffset, -toOffset)
  }, [isOpen, currentRatio])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
      cancelSnapAnim(false)
      window.clearTimeout(suppressTimerRef.current)
    }
  }, [])

  function scheduleSuppressReset() {
    window.clearTimeout(suppressTimerRef.current)
    suppressTimerRef.current = window.setTimeout(() => {
      suppressTimerRef.current = 0
      suppressHandleClickRef.current = false
    }, 0)
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>, fromHandle: boolean) {
    if (event.button !== 0 || !event.isPrimary) return
    if (!fromHandle && event.target instanceof Element) {
      if (
        event.target.closest(
          'button, a, input, textarea, select, [role="slider"], [role="button"], [contenteditable="true"]'
        )
      ) {
        return
      }
    }
    const sheet = sheetRef.current
    if (!sheet) return

    dragCleanupRef.current?.()
    window.clearTimeout(suppressTimerRef.current)
    suppressTimerRef.current = 0
    suppressHandleClickRef.current = false

    const releaseSelection = holdSelection(event.currentTarget)
    if (fromHandle) {
      const handleEl = event.currentTarget.querySelector('.ir-sheet-handle') ?? event.currentTarget
      fromPointer(handleEl)
    }

    // Cache layout geometry once on pointerdown before any writes.
    const target = event.currentTarget
    const pointerId = event.pointerId
    const startY = event.clientY
    const vh = Math.max(240, window.innerHeight)
    const snapList = pointsRef.current
    const snapPxList = snapList.map((ratio) => snapHeightPx(ratio, vh))
    const minPx = snapPxList[0]
    const maxPx = snapPxList[snapPxList.length - 1]
    const maxDragHeight = Math.min(Math.max(MIN_SHEET_PX, vh - 16), maxPx + 28)
    const rect = sheet.getBoundingClientRect()
    const startHeight = clamp(vh - rect.top, 0, maxDragHeight)
    const samples: { y: number; t: number }[] = [{ y: startY, t: performance.now() }]

    if (!sheet.hasAttribute('data-interacting')) sheet.dataset.interacting = ''

    let activeDrag = false
    let latestDesired = startHeight
    let latestBelow = 0
    let currentSheetY = maxDragHeight - startHeight
    let currentFooterY = -currentSheetY
    let currentBackdropOpacity = ''
    let pendingY = startY
    let rafId = 0

    const controller = new AbortController()
    const { signal } = controller

    const computeFrame = (clientY: number) => {
      const dy = clientY - startY
      const desired = startHeight - dy
      latestDesired = desired

      if (desired >= minPx) {
        latestBelow = 0
        const visibleH =
          desired > maxPx
            ? Math.min(maxDragHeight, maxPx + Math.min(28, (desired - maxPx) * 0.22))
            : desired
        currentSheetY = maxDragHeight - visibleH
        currentFooterY = -currentSheetY
        currentBackdropOpacity = ''
      } else {
        const below = minPx - desired
        latestBelow = below
        const baseOffset = maxDragHeight - minPx
        if (dismissibleRef.current) {
          currentSheetY = baseOffset + below
          currentFooterY = -baseOffset
          const fade = clamp(1 - (below / Math.max(120, minPx)) * 0.85, 0.15, 1)
          currentBackdropOpacity = fade.toFixed(3)
        } else {
          const resist = Math.min(24, below * 0.22)
          currentSheetY = baseOffset + resist
          currentFooterY = -baseOffset
          currentBackdropOpacity = ''
        }
      }
    }

    const paintFrame = () => {
      const node = sheetRef.current
      if (!node) return
      node.style.transform = `translate3d(0, ${Math.round(currentSheetY)}px, 0)`
      const footerNode = footerRef.current
      if (footerNode) {
        footerNode.style.transform = `translate3d(0, ${Math.round(currentFooterY)}px, 0)`
      }
      const backdrop = backdropRef.current
      if (backdrop && backdrop.style.opacity !== currentBackdropOpacity) {
        backdrop.style.opacity = currentBackdropOpacity
      }
    }

    const flushFrame = () => {
      rafId = 0
      computeFrame(pendingY)
      paintFrame()
    }

    const stopListeners = () => {
      controller.abort()
      releaseSelection()
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
      if (target.hasPointerCapture(pointerId)) {
        try {
          target.releasePointerCapture(pointerId)
        } catch {
          // Capture already released.
        }
      }
      if (dragCleanupRef.current === teardown) dragCleanupRef.current = null
    }

    const teardown = () => {
      stopListeners()
      clearInlineStyles()
    }
    dragCleanupRef.current = teardown

    const cancel = () => {
      stopListeners()
      if (!activeDrag) return
      setDragging(false)
      scheduleSuppressReset()
      const targetPx = snapPxList[activeSnapRef.current] ?? minPx
      const targetOffset = maxDragHeight - targetPx
      animateSnapTransform(
        maxDragHeight,
        currentSheetY,
        targetOffset,
        currentFooterY,
        -targetOffset,
        currentBackdropOpacity || undefined
      )
    }

    const computeVelocity = (endClientY: number) => {
      const now = performance.now()
      const lastRecorded = samples[samples.length - 1]
      // If the pointer stopped moving before release, treat velocity as zero instead of replaying an old flick.
      if (!lastRecorded || now - lastRecorded.t > 80) return 0
      while (samples.length > 1 && now - samples[0].t > 100) {
        samples.shift()
      }
      const first = samples[0]
      const dt = now - first.t
      if (dt < 4) return 0
      return (endClientY - first.y) / dt
    }

    const finish = (endClientY: number) => {
      stopListeners()
      if (!activeDrag) return

      computeFrame(endClientY)

      const vy = computeVelocity(endClientY)
      const totalDy = endClientY - startY
      const desired = latestDesired
      const below = latestBelow
      const canDismiss = dismissibleRef.current
      const dismissDistance = Math.min(120, minPx * 0.35)
      const flickDown =
        vy > 0.65 && (below > 20 || (activeSnapRef.current === 0 && totalDy > 44))
      const shouldDismiss = canDismiss && (below > dismissDistance || flickDown)

      if (shouldDismiss) {
        dismissDimRef.current = currentBackdropOpacity
        clearInlineStyles()
        setDragging(false)
        scheduleSuppressReset()
        changeOpen(false)
        return
      }

      const projected = clamp(desired - vy * 140, minPx, maxPx)
      let best = 0
      let bestDist = Infinity
      for (let i = 0; i < snapPxList.length; i++) {
        const dist = Math.abs(snapPxList[i] - projected)
        if (dist < bestDist) {
          bestDist = dist
          best = i
        }
      }

      const targetOffset = maxDragHeight - snapPxList[best]
      if (best !== activeSnapRef.current) {
        skipSnapAnimRef.current = true
      }

      setDragging(false)
      scheduleSuppressReset()
      changeSnap(best)

      animateSnapTransform(
        maxDragHeight,
        currentSheetY,
        targetOffset,
        currentFooterY,
        -targetOffset,
        currentBackdropOpacity || undefined
      )

      const node = sheetRef.current
      if (desired > maxPx + 10 && best === snapPxList.length - 1) {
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
          cancelSnapAnim(false)
          setDragging(true)
          const node = sheetRef.current
          if (node) {
            node.style.height = `${Math.round(maxDragHeight)}px`
          }
          try {
            target.setPointerCapture(pointerId)
          } catch {
            // Pointer may have lifted before capture.
          }
          samples.push({ y: ev.clientY, t: performance.now() })
          pendingY = ev.clientY
          computeFrame(pendingY)
          paintFrame()
          return
        }

        const now = performance.now()
        samples.push({ y: ev.clientY, t: now })
        while (samples.length > 8 && now - samples[0].t > 120) {
          samples.shift()
        }

        pendingY = ev.clientY
        if (!rafId) {
          rafId = requestAnimationFrame(flushFrame)
        }
      },
      { signal }
    )

    window.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        if (activeDrag) finish(ev.clientY)
        else stopListeners()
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
        else stopListeners()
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
      {trigger && (
        <D.Trigger asChild ref={triggerRef}>
          {trigger}
        </D.Trigger>
      )}
      <D.Portal>
        <D.Overlay
          ref={(node) => {
            backdropRef.current = node
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-backdrop ir-backdrop-live ir-sheet-backdrop"
          data-dragging={dragging ? 'true' : undefined}
        />
        <D.Content
          ref={(node) => {
            sheetRef.current = node
            applyScopedContext(node, triggerRef.current)
          }}
          style={sheetStyle}
          className="iris ir-sheet-panel"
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

          {footer !== undefined && (
            <div ref={footerRef} className="ir-sheet-footer">
              {footer}
            </div>
          )}
        </D.Content>
      </D.Portal>
      <ModalBackdropFade open={isOpen} sourceRef={triggerRef} from={dismissDimRef} />
    </D.Root>
  )
}
