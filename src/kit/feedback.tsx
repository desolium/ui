import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import CircleCheck from 'lucide-react/icons/circle-check'
import CircleX from 'lucide-react/icons/circle-x'
import Clock3 from 'lucide-react/icons/clock-3'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import { holdSelection, type ControlSize } from './shared'

let reducedMotionQuery: MediaQueryList | null | undefined

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  if (reducedMotionQuery === undefined) {
    reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
  }
  return reducedMotionQuery?.matches ?? false
}

function BuildMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9.5" strokeDasharray="8 5 33 14" transform="rotate(-74 12 12)" />
    </svg>
  )
}

const statuses = { ready: CircleCheck, building: BuildMark, failed: CircleX, queued: Clock3 }

export interface BadgeProps {
  status: keyof typeof statuses
  children?: ReactNode
  size?: ControlSize
  /** Drop the pill and color only the symbol, for rows that repeat a status. */
  quiet?: boolean
}

export function Badge({ status, children, size = 'medium', quiet }: BadgeProps) {
  const Icon = statuses[status]
  const markRef = useRef<HTMLSpanElement>(null)
  const [transition, setTransition] = useState({ status, changes: 0 })

  if (transition.status !== status) {
    setTransition({ status, changes: transition.changes + 1 })
  }

  useEffect(() => {
    if (transition.changes > 0) respond(markRef.current, 'pop')
  }, [transition.changes])

  const changed = transition.changes > 0
  return (
    <span
      className="iris ir-badge"
      data-status={status}
      data-size={size}
      data-quiet={quiet || undefined}
    >
      <span
        key={transition.changes}
        ref={markRef}
        className="ir-badge-mark"
        data-changed={changed || undefined}
        aria-hidden
      >
        <Icon size={size === 'small' || quiet ? 14 : 16} />
      </span>
      <span key={'label-' + transition.changes} data-changed={changed || undefined}>
        {children ?? status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    </span>
  )
}

export interface ProgressProps {
  label: string
  value: number
}

export function Progress({ label, value }: ProgressProps) {
  const pct = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0
  const rootRef = useRef<HTMLDivElement>(null)
  const valueRef = useRef<HTMLSpanElement>(null)
  const prevPct = useRef(pct)
  const [completing, setCompleting] = useState(false)
  const [labelState, setLabelState] = useState({ label, changes: 0 })

  if (labelState.label !== label) {
    setLabelState({ label, changes: labelState.changes + 1 })
  }

  useEffect(() => {
    const previous = prevPct.current
    prevPct.current = pct
    if (pct < 100) {
      setCompleting(false)
      return
    }
    if (previous < 100 && pct === 100) {
      respond(valueRef.current, 'pop')
      if (!prefersReducedMotion(rootRef.current)) setCompleting(true)
    }
  }, [pct])

  useEffect(() => {
    if (!completing) return
    const timer = window.setTimeout(() => setCompleting(false), 660)
    return () => window.clearTimeout(timer)
  }, [completing])

  return (
    <div
      ref={rootRef}
      className="iris ir-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`${pct}%`}
      data-completing={completing || undefined}
      style={{ '--progress': pct / 100 } as CSSProperties}
    >
      <span className="ir-row">
        <span
          key={labelState.changes}
          className="ir-progress-label"
          data-changed={labelState.changes > 0 || undefined}
        >
          {label}
        </span>
        <span ref={valueRef} className="ir-value">
          <span className="ir-pct">{pct}</span>%
        </span>
      </span>
      <div className="ir-meter" aria-hidden>
        <i />
        {completing && (
          <span className="ir-meter-sweep" onAnimationEnd={() => setCompleting(false)} />
        )}
      </div>
      {completing && <span className="ir-meter-glow" aria-hidden />}
    </div>
  )
}

export interface ToastProps {
  open: boolean
  title: string
  description?: string
  onDismiss: () => void
  duration?: number
  action?: ReactNode
  milestone?: boolean
  icon?: ReactNode
}

interface SwipeState {
  id: number
  startX: number
  startY: number
  startT: number
  lastX: number
  lastT: number
  vx: number
  width: number
  dx: number
  locked: boolean
}

export function Toast({
  open,
  title,
  description,
  onDismiss,
  action,
  duration = 5000,
  milestone = false,
  icon = <CircleCheck size={20} />,
}: ToastProps) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [swipeExit, setSwipeExit] = useState<number | null>(null)
  const [visible, setVisible] = useState(open)
  const [notice, setNotice] = useState({
    open,
    title,
    description,
    duration,
    titleChanges: 0,
    descChanges: 0,
    timerKey: 0,
  })

  if (
    notice.open !== open ||
    notice.title !== title ||
    notice.description !== description ||
    notice.duration !== duration
  ) {
    const opening = !notice.open && open
    const replaced = notice.open && open
    setNotice({
      open,
      title,
      description,
      duration,
      titleChanges: opening ? 0 : replaced && notice.title !== title ? notice.titleChanges + 1 : notice.titleChanges,
      descChanges:
        opening
          ? 0
          : replaced && notice.description !== description
            ? notice.descChanges + 1
            : notice.descChanges,
      timerKey:
        opening ||
        (replaced &&
          (notice.title !== title || notice.description !== description || notice.duration !== duration))
          ? notice.timerKey + 1
          : notice.timerKey,
    })
  }

  const root = useRef<HTMLDivElement>(null)
  const iconRef = useRef<HTMLDivElement>(null)
  const dismiss = useRef(onDismiss)
  const remaining = useRef(duration)
  const prevNotice = useRef({ open, title, description })
  const swipe = useRef<SwipeState | null>(null)
  const dragRaf = useRef(0)

  const hasTimer = Number.isFinite(duration) && duration > 0
  const paused = hover || focus || dragging

  function stopDragFrame() {
    if (dragRaf.current) {
      window.cancelAnimationFrame(dragRaf.current)
      dragRaf.current = 0
    }
  }

  function paintDrag(dx: number, width: number) {
    const el = root.current
    if (!el) return
    el.style.setProperty('--toast-x', `${dx}px`)
    el.style.setProperty('--toast-opacity', String(Math.max(0.28, 1 - Math.abs(dx) / (width * 1.15))))
  }

  function clearDragStyle() {
    const el = root.current
    if (!el) return
    el.style.removeProperty('--toast-x')
    el.style.removeProperty('--toast-opacity')
  }

  useEffect(() => {
    dismiss.current = onDismiss
  }, [onDismiss])

  useLayoutEffect(() => {
    if (dragging) return
    const el = root.current
    if (!el) return
    if (!open && swipeExit !== null) {
      el.style.setProperty('--toast-x', `${swipeExit}px`)
      el.style.removeProperty('--toast-opacity')
    } else {
      clearDragStyle()
    }
  }, [dragging, open, swipeExit])

  useEffect(() => () => stopDragFrame(), [])

  useEffect(() => {
    if (open) {
      stopDragFrame()
      setVisible(true)
      setSwipeExit(null)
      setDragging(false)
      swipe.current = null
      clearDragStyle()
      return
    }
    stopDragFrame()
    setHover(false)
    setFocus(false)
    setDragging(false)
    swipe.current = null
    const delay = prefersReducedMotion(root.current) ? 0 : 120
    const timer = window.setTimeout(() => {
      setVisible(false)
      setSwipeExit(null)
      clearDragStyle()
    }, delay)
    return () => window.clearTimeout(timer)
  }, [open])

  // Answer once when a fresh notification replaces one that is already visible.
  useEffect(() => {
    const prev = prevNotice.current
    prevNotice.current = { open, title, description }
    if (prev.open && open && (prev.title !== title || prev.description !== description)) {
      respond(root.current, 'glow')
      respond(iconRef.current, 'pop')
    }
  }, [open, title, description])

  // Preserve the time left when a user pauses on the notification or its action.
  useEffect(() => {
    remaining.current = Number.isFinite(duration) ? Math.max(0, duration) : 0
  }, [open, duration, title, description])

  useEffect(() => {
    if (!open || paused || !hasTimer) return
    const start = performance.now()
    const timer = window.setTimeout(() => dismiss.current(), Math.max(0, remaining.current))
    return () => {
      window.clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (performance.now() - start))
    }
  }, [open, duration, paused, hasTimer, title, description])

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (!open || e.pointerType !== 'touch' || !e.isPrimary) return
    if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return
    const width = root.current?.getBoundingClientRect().width || 352
    swipe.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startT: e.timeStamp,
      lastX: e.clientX,
      lastT: e.timeStamp,
      vx: 0,
      width,
      dx: 0,
      locked: false,
    }
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (open && e.pointerType !== 'touch' && !hover) setHover(true)
    const s = swipe.current
    if (!s || s.id !== e.pointerId || !e.isPrimary) return
    const dx = e.clientX - s.startX
    const dy = e.clientY - s.startY
    if (!s.locked) {
      if (Math.hypot(dx, dy) < 6) return
      if (Math.abs(dy) > Math.abs(dx)) {
        swipe.current = null
        return
      }
      s.locked = true
      holdSelection(e.currentTarget)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic touch events without an active pointer still track within the element.
      }
      setDragging(true)
    }
    const dt = e.timeStamp - s.lastT
    if (dt >= 8) {
      s.vx = (e.clientX - s.lastX) / dt
      s.lastX = e.clientX
      s.lastT = e.timeStamp
    }
    s.dx = dx
    if (!dragRaf.current) {
      paintDrag(s.dx, s.width)
      dragRaf.current = window.requestAnimationFrame(() => {
        dragRaf.current = 0
        if (swipe.current?.locked) paintDrag(swipe.current.dx, swipe.current.width)
      })
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const s = swipe.current
    if (!s || s.id !== e.pointerId) return
    swipe.current = null
    stopDragFrame()
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (!s.locked) return
    const dx = e.clientX - s.startX
    paintDrag(dx, s.width)
    const pastDistance = Math.abs(dx) >= Math.max(84, s.width * 0.35)
    const freshVelocity = e.timeStamp - s.lastT <= 60 && s.lastT - s.startT >= 8 ? s.vx : 0
    const isFlick =
      Math.abs(dx) >= 48 && Math.abs(freshVelocity) >= 0.65 && Math.sign(freshVelocity) === Math.sign(dx)
    setDragging(false)
    if (pastDistance || isFlick) {
      if (prefersReducedMotion(root.current)) {
        setSwipeExit(null)
      } else {
        setSwipeExit(Math.sign(dx || s.vx || 1) * Math.round(s.width * 0.85))
      }
      dismiss.current()
    }
  }

  function cancelSwipe(e: ReactPointerEvent<HTMLDivElement>) {
    setHover(false)
    const s = swipe.current
    if (!s) return
    stopDragFrame()
    if (e.currentTarget.hasPointerCapture(s.id)) {
      e.currentTarget.releasePointerCapture(s.id)
    }
    swipe.current = null
    setDragging(false)
  }

  if (!open && !visible) return null

  return (
    <div
      ref={root}
      className="iris ir-toast"
      data-open={open}
      data-paused={open && hasTimer && paused ? 'true' : undefined}
      data-dragging={dragging || undefined}
      data-swiped={swipeExit !== null || undefined}
      inert={!open}
      onPointerDown={handlePointerDown}
      onPointerEnter={(e) => {
        if (open && e.pointerType !== 'touch') setHover(true)
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => setHover(false)}
      onPointerCancel={cancelSwipe}
      onLostPointerCapture={(e) => {
        if (swipe.current) cancelSwipe(e)
      }}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false)
      }}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape' && !e.defaultPrevented) {
          e.stopPropagation()
          onDismiss()
        }
      }}
    >
      {icon && (
        <div ref={iconRef} className="ir-toast-icon" aria-hidden data-milestone={open && milestone}>
          {icon}
        </div>
      )}
      <div className="ir-toast-main">
        <div role="status" aria-live="polite" aria-atomic="true">
          <strong key={notice.titleChanges} data-changed={notice.titleChanges > 0 || undefined}>
            {title}
          </strong>
          {description && (
            <p key={'message-' + notice.descChanges} data-changed={notice.descChanges > 0 || undefined}>
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      <button
        {...pressFeedback}
        className="ir-close"
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
      >
        <X size={16} aria-hidden />
      </button>
      {open && hasTimer && (
        <span className="ir-toast-timer" aria-hidden="true">
          <i
            key={notice.timerKey}
            style={{
              animationDuration: `${duration}ms`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </span>
      )}
    </div>
  )
}
