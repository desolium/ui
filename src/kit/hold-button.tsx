import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import Check from 'lucide-react/icons/check'
import { pressFeedback } from './press'
import { respond } from './respond'
import { holdSelection } from './shared'

export interface HoldButtonProps {
  children: ReactNode
  onConfirm?: () => void
  duration?: number
  doneLabel?: string
  disabled?: boolean
  icon?: ReactNode
}

type Phase = 'idle' | 'holding' | 'armed' | 'done'
type InputSource = { type: 'pointer'; id: number } | { type: 'key'; key: string }

let reducedMotionQuery: MediaQueryList | null | undefined

function isReducedMotion(element: HTMLElement | null) {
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

export function HoldButton({
  children,
  onConfirm,
  duration = 900,
  doneLabel = 'Confirmed',
  disabled,
  icon,
}: HoldButtonProps) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [step, setStep] = useState(0)
  const [released, setReleased] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const hintId = useId()

  const buttonRef = useRef<HTMLButtonElement>(null)
  const checkRef = useRef<SVGSVGElement>(null)
  const progressRef = useRef(0)
  const rafRef = useRef(0)
  const doneTimerRef = useRef(0)
  const armTimerRef = useRef(0)
  const releaseTimerRef = useRef(0)
  const physicalTimerRef = useRef(0)
  const holdInputRef = useRef<InputSource | null>(null)
  const completedInputRef = useRef<InputSource | null>(null)
  const rectRef = useRef<DOMRect | null>(null)
  const sawPhysicalRef = useRef(false)
  const listenersRef = useRef<AbortController | null>(null)
  const onConfirmRef = useRef(onConfirm)
  const doneLabelRef = useRef(doneLabel)
  onConfirmRef.current = onConfirm
  doneLabelRef.current = doneLabel

  const holdMs = Number.isFinite(duration) && duration > 0 ? duration : 900

  function setProgress(value: number) {
    progressRef.current = value
    buttonRef.current?.style.setProperty('--progress', String(value))
  }

  function stopFrame() {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }

  function clearListeners() {
    listenersRef.current?.abort()
    listenersRef.current = null
  }

  function clearTimers() {
    window.clearTimeout(doneTimerRef.current)
    window.clearTimeout(armTimerRef.current)
    window.clearTimeout(releaseTimerRef.current)
    doneTimerRef.current = 0
    armTimerRef.current = 0
    releaseTimerRef.current = 0
  }

  function markPhysicalRelease() {
    window.clearTimeout(physicalTimerRef.current)
    physicalTimerRef.current = window.setTimeout(() => {
      sawPhysicalRef.current = false
    }, 50)
  }

  function retreat() {
    stopFrame()
    const start = progressRef.current
    if (start <= 0 || isReducedMotion(buttonRef.current)) {
      setProgress(0)
      return
    }
    const retreatMs = Math.max(60, Math.round(start * 160))
    const startedAt = performance.now()
    const frame = (now: number) => {
      const t = Math.min(1, (now - startedAt) / retreatMs)
      const eased = 1 - (1 - t) * (1 - t)
      setProgress(start * (1 - eased))
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(frame)
      } else {
        rafRef.current = 0
        setProgress(0)
      }
    }
    rafRef.current = window.requestAnimationFrame(frame)
  }

  function confirmAction(source: InputSource | null) {
    stopFrame()
    clearListeners()
    clearTimers()
    holdInputRef.current = null
    rectRef.current = null
    completedInputRef.current = source
    setProgress(0)
    setStep(0)
    setReleased(false)
    setPhase('done')
    setAnnouncement(doneLabelRef.current)
    onConfirmRef.current?.()
    doneTimerRef.current = window.setTimeout(() => {
      setPhase('idle')
      setAnnouncement('')
    }, 1800)
  }

  function cancelHold(reason: 'release' | 'cancel' = 'cancel') {
    if (!holdInputRef.current) return
    holdInputRef.current = null
    rectRef.current = null
    clearListeners()
    markPhysicalRelease()
    setStep(0)
    setPhase('idle')
    retreat()
    window.clearTimeout(releaseTimerRef.current)
    if (reason === 'release') {
      respond(buttonRef.current, 'refuse')
      setReleased(true)
      setAnnouncement('Hold longer to confirm.')
      releaseTimerRef.current = window.setTimeout(() => {
        setReleased(false)
        setAnnouncement('')
      }, 1100)
    } else {
      setReleased(false)
      setAnnouncement('')
    }
  }

  function disarm() {
    clearTimers()
    setProgress(0)
    setReleased(false)
    setPhase('idle')
    setAnnouncement('')
  }

  function startHold(source: InputSource) {
    if (disabled) return
    if (
      completedInputRef.current &&
      completedInputRef.current.type === source.type &&
      (source.type === 'pointer'
        ? completedInputRef.current.type === 'pointer' && completedInputRef.current.id === source.id
        : completedInputRef.current.type === 'key' && completedInputRef.current.key === source.key)
    ) {
      return
    }
    stopFrame()
    clearListeners()
    clearTimers()
    holdInputRef.current = source
    setReleased(false)
    setAnnouncement('')
    setPhase('holding')
    const reduced = isReducedMotion(buttonRef.current)
    const startProgress = reduced ? 0 : progressRef.current
    if (startProgress === 0) setProgress(0)
    const startedAt = performance.now()
    let currentStep = startProgress >= 2 / 3 ? 3 : startProgress >= 1 / 3 ? 2 : 1
    setStep(currentStep)

    const controller = new AbortController()
    listenersRef.current = controller
    const { signal } = controller
    window.addEventListener('blur', () => cancelHold('cancel'), { signal })
    window.addEventListener('pagehide', () => cancelHold('cancel'), { signal })
    if (source.type === 'pointer') {
      const end = (event: globalThis.PointerEvent) => {
        if (event.pointerId !== source.id) return
        markPhysicalRelease()
        if (completedInputRef.current?.type === 'pointer' && completedInputRef.current.id === source.id) {
          completedInputRef.current = null
        }
        cancelHold(event.type === 'pointercancel' ? 'cancel' : 'release')
      }
      window.addEventListener('pointerup', end, { capture: true, signal })
      window.addEventListener('pointercancel', end, { capture: true, signal })
    }

    const tick = (now: number) => {
      if (!holdInputRef.current) return
      const next = Math.min(1, startProgress + (now - startedAt) / holdMs)
      if (!reduced) setProgress(next)
      const nextStep = next >= 2 / 3 ? 3 : next >= 1 / 3 ? 2 : 1
      if (nextStep !== currentStep) {
        currentStep = nextStep
        setStep(nextStep)
      }
      if (next >= 1) {
        confirmAction(source)
        return
      }
      rafRef.current = window.requestAnimationFrame(tick)
    }
    rafRef.current = window.requestAnimationFrame(tick)
  }

  useEffect(() => {
    if (phase !== 'done') return
    respond(buttonRef.current, 'glow')
    respond(checkRef.current, 'pop')
  }, [phase])

  useEffect(() => {
    if (!disabled) return
    stopFrame()
    clearListeners()
    clearTimers()
    holdInputRef.current = null
    completedInputRef.current = null
    setProgress(0)
    setStep(0)
    setReleased(false)
    setPhase('idle')
    setAnnouncement('')
  }, [disabled])

  useEffect(
    () => () => {
      stopFrame()
      clearListeners()
      clearTimers()
      window.clearTimeout(physicalTimerRef.current)
    },
    []
  )

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || !event.isPrimary || event.button !== 0) return
    holdSelection(event.currentTarget)
    rectRef.current = event.currentTarget.getBoundingClientRect()
    window.clearTimeout(physicalTimerRef.current)
    sawPhysicalRef.current = true
    completedInputRef.current = null
    startHold({ type: 'pointer', id: event.pointerId })
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const active = holdInputRef.current
    if (!active || active.type !== 'pointer' || active.id !== event.pointerId) return
    const box = rectRef.current
    if (
      box &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    ) {
      cancelHold('release')
    }
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    markPhysicalRelease()
    if (completedInputRef.current?.type === 'pointer' && completedInputRef.current.id === event.pointerId) {
      completedInputRef.current = null
    }
    if (holdInputRef.current?.type === 'pointer' && holdInputRef.current.id === event.pointerId) {
      cancelHold(event.type === 'pointercancel' ? 'cancel' : 'release')
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      if (holdInputRef.current) {
        event.preventDefault()
        cancelHold('cancel')
        setAnnouncement('Hold canceled.')
        releaseTimerRef.current = window.setTimeout(() => setAnnouncement(''), 1100)
      } else if (phase === 'armed') {
        event.preventDefault()
        disarm()
        setAnnouncement('Canceled.')
        releaseTimerRef.current = window.setTimeout(() => setAnnouncement(''), 1100)
      }
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    window.clearTimeout(physicalTimerRef.current)
    sawPhysicalRef.current = true
    if (event.repeat) return
    startHold({ type: 'key', key: event.key })
  }

  function handleKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== ' ' && event.key !== 'Enter') return
    markPhysicalRelease()
    if (completedInputRef.current?.type === 'key' && completedInputRef.current.key === event.key) {
      completedInputRef.current = null
    }
    if (holdInputRef.current?.type === 'key' && holdInputRef.current.key === event.key) {
      cancelHold('release')
    }
  }

  function handleBlur() {
    completedInputRef.current = null
    markPhysicalRelease()
    if (holdInputRef.current) cancelHold('cancel')
    else if (phase === 'armed') disarm()
  }

  // Assistive technology can fire a zero-detail click without a preceding
  // pointer or keyboard hold. Offer a two-step confirmation for that path.
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (disabled) return
    if (sawPhysicalRef.current) {
      sawPhysicalRef.current = false
      window.clearTimeout(physicalTimerRef.current)
      return
    }
    if (event.detail !== 0 || holdInputRef.current) return
    if (phase === 'armed') {
      confirmAction(null)
      return
    }
    clearTimers()
    setProgress(0)
    setReleased(false)
    setPhase('armed')
    setAnnouncement('Activate again to confirm.')
    armTimerRef.current = window.setTimeout(() => {
      setPhase('idle')
      setAnnouncement('')
    }, 4000)
  }

  const idleVisible = phase === 'idle' || phase === 'holding'
  const idleContent = (
    <>
      {icon && (
        <span className="ir-hold-button-icon" aria-hidden>
          {icon}
        </span>
      )}
      <span className="ir-hold-button-text">{children}</span>
    </>
  )
  const doneLabelNode = <span className="ir-hold-button-text">{doneLabel}</span>

  return (
    <span className="iris ir-hold-button" data-disabled={disabled || undefined}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        className="ir-hold-button-trigger"
        data-state={phase}
        data-step={phase === 'holding' ? step : undefined}
        data-released={released || undefined}
        aria-describedby={hintId}
        {...pressFeedback}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={handleBlur}
        onClick={handleClick}
        onContextMenu={(event) => {
          if (holdInputRef.current?.type === 'pointer') event.preventDefault()
        }}
      >
        <span className="ir-hold-button-face" aria-hidden>
          <span className="ir-hold-button-glow" />
        </span>
        <span className="ir-hold-button-label">
          <span
            className="ir-hold-button-slot"
            data-slot="idle"
            data-visible={idleVisible}
            aria-hidden={!idleVisible || undefined}
          >
            {idleContent}
          </span>
          <span
            className="ir-hold-button-slot"
            data-slot="done"
            data-visible={phase === 'done'}
            aria-hidden={phase !== 'done' || undefined}
          >
            <span
              key={phase === 'done' ? 'done' : 'idle'}
              className={phase === 'done' ? 'ir-hold-button-done ir-change' : 'ir-hold-button-done'}
            >
              <Check ref={checkRef} size={16} aria-hidden />
              {doneLabelNode}
            </span>
          </span>
          {phase === 'holding' && (
            <span className="ir-hold-button-slot ir-hold-button-reduced" aria-hidden>
              Holding {step}/3
            </span>
          )}
          {phase === 'armed' && (
            <span className="ir-hold-button-slot ir-change" data-visible="true">
              Confirm?
            </span>
          )}
        </span>
        <span className="ir-hold-button-overlay" aria-hidden>
          <span className="ir-hold-button-fill">
            <span className="ir-hold-button-label">
              <span className="ir-hold-button-slot" data-visible="true">
                {idleContent}
              </span>
              <span className="ir-hold-button-slot" data-visible="false">
                <Check size={16} aria-hidden />
                {doneLabelNode}
              </span>
            </span>
          </span>
          <span className="ir-hold-button-steps">
            <i data-lit={step >= 1 || phase === 'done' || undefined} />
            <i data-lit={step >= 2 || phase === 'done' || undefined} />
            <i data-lit={step >= 3 || phase === 'done' || undefined} />
          </span>
        </span>
      </button>
      <span id={hintId} className="ir-sr">
        Press and hold to confirm, or activate twice.
      </span>
      <span className="ir-sr" role="status">
        {announcement}
      </span>
    </span>
  )
}
