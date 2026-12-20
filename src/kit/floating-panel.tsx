import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import ChevronUp from 'lucide-react/icons/chevron-up'
import GripVertical from 'lucide-react/icons/grip-vertical'
import X from 'lucide-react/icons/x'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { clamp, holdSelection } from './shared'

export interface FloatingPanelPosition {
  x: number
  y: number
}

export interface FloatingPanelProps {
  /** Visible title in the drag bar and accessible name for the panel region. */
  title: string
  /** Optional icon rendered beside the title. */
  icon?: ReactNode
  /** Content rendered inside the collapsible panel body. */
  children: ReactNode
  /** Controlled visibility. */
  open?: boolean
  /** Initial visibility when uncontrolled. Defaults to `true`. */
  defaultOpen?: boolean
  /** Called when the panel opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Controlled `{ x, y }` coordinates in pixels inside the bounding viewport or container. */
  position?: FloatingPanelPosition
  /** Initial `{ x, y }` coordinates when uncontrolled. Defaults to `{ x: 16, y: 16 }`. */
  defaultPosition?: FloatingPanelPosition
  /** Called when the panel moves via pointer drag or keyboard nudging. */
  onPositionChange?: (position: FloatingPanelPosition) => void
  /** Controlled collapsed state. Shows only the title bar when `true`. */
  collapsed?: boolean
  /** Initial collapsed state when uncontrolled. Defaults to `false`. */
  defaultCollapsed?: boolean
  /** Called when the panel collapses or expands. */
  onCollapsedChange?: (collapsed: boolean) => void
  /** Show the collapse/expand toggle and allow double-clicking the title bar to fold. Defaults to `true`. */
  collapsible?: boolean
  /** Show a close button in the title bar and allow Escape inside the panel to close it. Defaults to `true`. */
  closable?: boolean
  /**
   * Position the panel within its nearest positioned parent instead of fixed to the viewport.
   * Defaults to `false`.
   */
  contained?: boolean
  /** Panel width in pixels or CSS length string. Defaults to `280`. */
  width?: number | string
  /** Minimum margin in pixels between the panel and its viewport or container edges. Defaults to `12`. */
  margin?: number
  /** Optional utility controls rendered in the title bar before collapse and close buttons. */
  actions?: ReactNode
  /** Optional element to receive focus when closing the panel from inside. */
  returnFocus?: RefObject<HTMLElement | null>
}

interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

const DEFAULT_POSITION: FloatingPanelPosition = { x: 16, y: 16 }
const DRAG_THRESHOLD = 3
const STEP_NORMAL = 4
const STEP_SHIFT = 16

function prefersReducedMotion(node: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (node?.closest('[data-motion="reduced"]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function findFallbackFocus(panel: HTMLElement | null): HTMLElement | null {
  const host = panel?.parentElement
  if (!host) return null
  const candidates = host.querySelectorAll<HTMLElement>(
    'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
  )
  for (const el of candidates) {
    if (!panel.contains(el)) return el
  }
  return null
}

function getBounds(panel: HTMLElement, contained: boolean, margin: number): Bounds {
  const safeMargin = Number.isFinite(margin) ? Math.max(0, margin) : 12
  const container = contained
    ? ((panel.offsetParent as HTMLElement | null) ?? panel.parentElement)
    : null
  const boundsW = container ? container.clientWidth : window.innerWidth
  const boundsH = container ? container.clientHeight : window.innerHeight
  const panelW = panel.offsetWidth
  const panelH = panel.offsetHeight
  const effX = Math.min(safeMargin, Math.max(0, Math.floor((boundsW - panelW) / 2)))
  const effY = Math.min(safeMargin, Math.max(0, Math.floor((boundsH - panelH) / 2)))
  return {
    minX: effX,
    maxX: Math.max(effX, Math.floor(boundsW - panelW - effX)),
    minY: effY,
    maxY: Math.max(effY, Math.floor(boundsH - panelH - effY)),
  }
}

export function FloatingPanel({
  title,
  icon,
  children,
  open,
  defaultOpen = true,
  onOpenChange,
  position,
  defaultPosition = DEFAULT_POSITION,
  onPositionChange,
  collapsed,
  defaultCollapsed = false,
  onCollapsedChange,
  collapsible = true,
  closable = true,
  contained = false,
  width = 280,
  margin = 12,
  actions,
  returnFocus,
}: FloatingPanelProps) {
  const baseId = useId()
  const titleId = `${baseId}-title`
  const bodyId = `${baseId}-body`
  const helpId = `${baseId}-help`

  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const isOpen = open ?? localOpen
  const [visible, setVisible] = useState(isOpen)
  const [localCollapsed, setLocalCollapsed] = useState(defaultCollapsed)
  const isCollapsed = collapsed ?? localCollapsed
  const [localPos, setLocalPos] = useState<FloatingPanelPosition>(() => ({
    x: Math.round(defaultPosition.x),
    y: Math.round(defaultPosition.y),
  }))
  const [bounds, setBounds] = useState<Bounds | null>(null)
  const [dragging, setDragging] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const panelRef = useRef<HTMLElement>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const prevOpenRef = useRef(isOpen)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const hadFocusInsideRef = useRef(false)
  const lastAnnouncementRef = useRef('')

  const rawPos = position ?? localPos
  const displayPos: FloatingPanelPosition = bounds
    ? {
        x: Math.round(clamp(rawPos.x, bounds.minX, bounds.maxX)),
        y: Math.round(clamp(rawPos.y, bounds.minY, bounds.maxY)),
      }
    : { x: Math.round(rawPos.x), y: Math.round(rawPos.y) }

  const displayPosRef = useRef(displayPos)
  displayPosRef.current = displayPos
  const onPositionChangeRef = useRef(onPositionChange)
  onPositionChangeRef.current = onPositionChange
  const controlledPosRef = useRef(position !== undefined)
  controlledPosRef.current = position !== undefined

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  const commitPosition = useCallback((next: FloatingPanelPosition) => {
    const rounded = { x: Math.round(next.x), y: Math.round(next.y) }
    if (!controlledPosRef.current) setLocalPos(rounded)
    onPositionChangeRef.current?.(rounded)
  }, [])

  function changeOpen(next: boolean) {
    if (open === undefined) setLocalOpen(next)
    onOpenChange?.(next)
  }

  function changeCollapsed(next: boolean) {
    if (!collapsible) return
    if (collapsed === undefined) setLocalCollapsed(next)
    onCollapsedChange?.(next)
    announce(next ? `${title} collapsed` : `${title} expanded`)
  }

  const restoreFocus = useCallback(() => {
    const panel = panelRef.current
    const doc = panel?.ownerDocument ?? (typeof document !== 'undefined' ? document : null)
    if (!doc) return
    const candidates = [
      returnFocus?.current ?? null,
      previousFocusRef.current,
      findFallbackFocus(panel),
    ]
    for (const candidate of candidates) {
      if (
        candidate &&
        candidate.isConnected &&
        (!panel || !panel.contains(candidate)) &&
        !candidate.matches(':disabled, [aria-disabled=true]')
      ) {
        candidate.focus({ preventScroll: true })
        return
      }
    }
  }, [returnFocus])

  function handleClose() {
    if (!closable) return
    const panel = panelRef.current
    const doc = panel?.ownerDocument
    if (panel && doc?.activeElement && panel.contains(doc.activeElement)) {
      hadFocusInsideRef.current = false
      restoreFocus()
    }
    changeOpen(false)
  }

  // Keep the panel mounted briefly during its close fade, then unmount.
  useEffect(() => {
    if (isOpen) {
      setVisible(true)
      return
    }
    dragCleanupRef.current?.()
    dragCleanupRef.current = null
    setDragging(false)
    if (!visible) return
    if (prefersReducedMotion(panelRef.current)) {
      setVisible(false)
      return
    }
    const timer = window.setTimeout(() => setVisible(false), 120)
    return () => window.clearTimeout(timer)
  }, [isOpen, visible])

  // Restore focus if the panel is closed externally while focus is inside.
  useLayoutEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = isOpen
    if (wasOpen && !isOpen && hadFocusInsideRef.current) {
      hadFocusInsideRef.current = false
      const doc = panelRef.current?.ownerDocument
      const active = doc?.activeElement
      if (!active || active === doc?.body || panelRef.current?.contains(active)) {
        restoreFocus()
      }
    }
  }, [isOpen, restoreFocus])

  // Keep bounds synchronized with panel size (including collapse/expand) and container/viewport size.
  useLayoutEffect(() => {
    if (!isOpen && !visible) return
    const panel = panelRef.current
    if (!panel) return

    const sync = () => {
      const next = getBounds(panel, contained, margin)
      setBounds((prev) =>
        prev &&
        prev.minX === next.minX &&
        prev.maxX === next.maxX &&
        prev.minY === next.minY &&
        prev.maxY === next.maxY
          ? prev
          : next
      )
    }

    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(panel)
    const host = contained
      ? ((panel.offsetParent as HTMLElement | null) ?? panel.parentElement)
      : null
    if (host) observer.observe(host)
    if (!contained) window.addEventListener('resize', sync)

    return () => {
      observer.disconnect()
      if (!contained) window.removeEventListener('resize', sync)
    }
  }, [isOpen, visible, contained, margin, isCollapsed, width])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  function markInteracting() {
    const panel = panelRef.current
    if (panel && !panel.hasAttribute('data-interacting')) {
      panel.dataset.interacting = ''
    }
  }

  function startPointerDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const panel = panelRef.current
    if (!panel) return

    dragCleanupRef.current?.()
    fromPointer(event.currentTarget)
    holdSelection(event.currentTarget)
    markInteracting()

    const handle = event.currentTarget
    const pointerId = event.pointerId
    const startClientX = event.clientX
    const startClientY = event.clientY
    const startPos = { ...displayPosRef.current }
    let activeDrag = false
    let limits = getBounds(panel, contained, margin)

    const controller = new AbortController()
    const { signal } = controller

    const teardown = () => {
      controller.abort()
      if (handle.hasPointerCapture(pointerId)) {
        try {
          handle.releasePointerCapture(pointerId)
        } catch {
          // Capture already released.
        }
      }
      if (dragCleanupRef.current === teardown) dragCleanupRef.current = null
    }
    dragCleanupRef.current = teardown

    const cancel = () => {
      teardown()
      if (!activeDrag) return
      setDragging(false)
      if (panelRef.current) {
        panelRef.current.style.transform = `translate3d(${startPos.x}px, ${startPos.y}px, 0)`
      }
      commitPosition(startPos)
    }

    const finish = () => {
      teardown()
      if (!activeDrag) return
      setDragging(false)
    }

    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== pointerId) return
        const dx = ev.clientX - startClientX
        const dy = ev.clientY - startClientY
        if (!activeDrag) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
          activeDrag = true
          limits = getBounds(panel, contained, margin)
          setDragging(true)
          try {
            handle.setPointerCapture(pointerId)
          } catch {
            // Pointer may have lifted before capture.
          }
        }

        const nextX = Math.round(clamp(startPos.x + dx, limits.minX, limits.maxX))
        const nextY = Math.round(clamp(startPos.y + dy, limits.minY, limits.maxY))
        const node = panelRef.current
        if (node) {
          node.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`
        }
        commitPosition({ x: nextX, y: nextY })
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

  function handleDragHandleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const panel = panelRef.current
    if (!panel) return

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const limits = getBounds(panel, contained, margin)
      const target =
        event.key === 'Home'
          ? { x: limits.minX, y: limits.minY }
          : { x: limits.maxX, y: limits.maxY }
      commitPosition(target)
      announce(`Moved ${title} to ${target.x}, ${target.y}`)
      return
    }

    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const step = event.shiftKey ? STEP_SHIFT : STEP_NORMAL
    const dx = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0
    const dy = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0
    const limits = getBounds(panel, contained, margin)
    const cur = displayPosRef.current
    const nextX = Math.round(clamp(cur.x + dx, limits.minX, limits.maxX))
    const nextY = Math.round(clamp(cur.y + dy, limits.minY, limits.maxY))

    if (nextX === cur.x && nextY === cur.y) {
      respond(panel, dx !== 0 ? 'edgeX' : 'edgeY', (dx || dy) > 0 ? 1 : -1)
      return
    }

    commitPosition({ x: nextX, y: nextY })
    announce(`Moved ${title} to ${nextX}, ${nextY}`)
  }

  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || !closable || dragging) return
    const field = event.target
    if (field instanceof HTMLInputElement && field.value) {
      const clear = field.closest('.ir-search')?.querySelector<HTMLButtonElement>('button.ir-close')
      if (clear) {
        event.preventDefault()
        clear.click()
        return
      }
    }
    event.preventDefault()
    event.stopPropagation()
    handleClose()
  }

  const panelWidth = typeof width === 'number' ? `${width}px` : width
  const safeMargin = Number.isFinite(margin) ? Math.max(0, margin) : 12
  const panelStyle = {
    width: panelWidth,
    transform: `translate3d(${displayPos.x}px, ${displayPos.y}px, 0)`,
    '--ir-fp-margin': `${safeMargin}px`,
  } as CSSProperties

  return (
    <>
      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
      {(isOpen || visible) && (
        <section
          ref={panelRef}
          aria-labelledby={titleId}
          className="iris ir-floating-panel"
          style={panelStyle}
          data-open={isOpen}
          data-contained={contained ? 'true' : undefined}
          data-collapsed={isCollapsed ? 'true' : undefined}
          data-dragging={dragging ? 'true' : undefined}
          inert={!isOpen}
          onPointerDownCapture={markInteracting}
          onKeyDownCapture={markInteracting}
          onInputCapture={markInteracting}
          onKeyDown={handlePanelKeyDown}
          onFocusCapture={(event) => {
            hadFocusInsideRef.current = true
            const from = event.relatedTarget
            if (from instanceof HTMLElement && !event.currentTarget.contains(from)) {
              previousFocusRef.current = from
            }
          }}
          onBlurCapture={(event) => {
            const next = event.relatedTarget
            if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
              hadFocusInsideRef.current = false
            }
          }}
        >
          <span id={helpId} className="ir-sr">
            Drag or use arrow keys to move. Hold Shift for 16 pixel steps.
          </span>

          <header className="ir-floating-panel-head">
            <button
              type="button"
              className="ir-floating-panel-handle"
              aria-describedby={helpId}
              onPointerDown={startPointerDrag}
              onKeyDown={handleDragHandleKeyDown}
              onDoubleClick={() => {
                if (collapsible) changeCollapsed(!isCollapsed)
              }}
            >
              <span className="ir-floating-panel-grip" aria-hidden="true">
                <GripVertical size={13} />
              </span>
              {icon && (
                <span className="ir-floating-panel-icon" aria-hidden="true">
                  {icon}
                </span>
              )}
              <span id={titleId} className="ir-floating-panel-title ir-cut">
                {title}
              </span>
            </button>

            <div className="ir-floating-panel-controls">
              {actions}
              {collapsible && (
                <button
                  type="button"
                  {...pressFeedback}
                  className="ir-floating-panel-btn"
                  aria-expanded={!isCollapsed}
                  aria-controls={bodyId}
                  aria-label={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}
                  title={isCollapsed ? 'Expand' : 'Collapse'}
                  onClick={() => changeCollapsed(!isCollapsed)}
                >
                  <span className="ir-floating-panel-chevron" aria-hidden="true">
                    <ChevronUp size={15} />
                  </span>
                </button>
              )}
              {closable && (
                <button
                  type="button"
                  {...pressFeedback}
                  className="ir-close"
                  aria-label={`Close ${title}`}
                  title="Close"
                  onClick={handleClose}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </header>

          <div
            id={bodyId}
            className="ir-floating-panel-body-wrap"
            inert={isCollapsed}
          >
            <div className="ir-floating-panel-body-clip">
              <div className="ir-floating-panel-body">{children}</div>
            </div>
          </div>
        </section>
      )}
    </>
  )
}
