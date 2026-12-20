import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from 'react'
import * as P from 'radix-ui/popover'
import * as Portal from 'radix-ui/portal'
import { Button } from './controls'
import { pressFeedback } from './press'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}
const directInput = {
  onPointerDownCapture: finishEntry,
  onKeyDownCapture: finishEntry,
  onInputCapture: finishEntry,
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
  const theme = readScopedAttr(source, 'data-theme')
  const motion = readScopedAttr(source, 'data-motion')
  if (theme) target.setAttribute('data-theme', theme)
  else target.removeAttribute('data-theme')
  if (motion) target.setAttribute('data-motion', motion)
  else target.removeAttribute('data-motion')
}

export interface TourStep {
  target: RefObject<HTMLElement | null>
  title: string
  content: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
}

export interface TourProps {
  label: string
  steps: readonly TourStep[]
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  step?: number
  defaultStep?: number
  onStepChange?: (step: number) => void
  onFinish?: () => void
}

interface TargetBox {
  top: number
  left: number
  width: number
  height: number
  radius: number
}

interface ActiveStep {
  index: number
  position: number
  total: number
  targetEl: HTMLElement
  box: TargetBox
}

const RING_PAD = 4

function isUsableTarget(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || !el.isConnected) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 || rect.height > 0
}

function measureTarget(el: HTMLElement): TargetBox {
  const rect = el.getBoundingClientRect()
  const style = el.ownerDocument.defaultView?.getComputedStyle(el)
  const parsed = style ? parseFloat(style.borderTopLeftRadius) : 0
  const baseRadius = Number.isFinite(parsed) ? parsed : 9
  const maxRadius = Math.min(rect.width, rect.height) / 2
  const clamped = Math.min(baseRadius, maxRadius)
  return {
    top: rect.top - RING_PAD,
    left: rect.left - RING_PAD,
    width: rect.width + RING_PAD * 2,
    height: rect.height + RING_PAD * 2,
    radius: clamped + RING_PAD,
  }
}

function sameBox(a: TargetBox, b: TargetBox) {
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height &&
    a.radius === b.radius
  )
}

function prefersReduced(node: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (node?.closest('[data-motion=reduced]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export function Tour({
  label,
  steps,
  open,
  defaultOpen = false,
  onOpenChange,
  step,
  defaultStep = 0,
  onStepChange,
  onFinish,
}: TourProps) {
  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const [localStep, setLocalStep] = useState(defaultStep)
  const [active, setActive] = useState<ActiveStep | null>(null)

  const isOpen = open ?? localOpen
  const rawStep = step ?? localStep

  const descId = useId()

  const anchorRef = useRef<HTMLElement | null>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const prevOpenRef = useRef(false)
  const prevTargetRef = useRef<HTMLElement | null>(null)
  const directionRef = useRef<1 | -1>(1)
  const animateRingRef = useRef(false)

  const setOpen = useCallback(
    (next: boolean) => {
      if (open === undefined) setLocalOpen(next)
      onOpenChange?.(next)
    },
    [open, onOpenChange]
  )

  const setStep = useCallback(
    (next: number) => {
      if (step === undefined) setLocalStep(next)
      onStepChange?.(next)
    },
    [step, onStepChange]
  )

  const getValidIndices = useCallback(() => {
    const valid: number[] = []
    for (let i = 0; i < steps.length; i++) {
      if (isUsableTarget(steps[i].target?.current)) valid.push(i)
    }
    return valid
  }, [steps])

  // Track open transitions: capture opener on open, reset uncontrolled step on close.
  useBeforePaint(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = isOpen
    if (isOpen && !wasOpen) {
      animateRingRef.current = false
      directionRef.current = 1
      prevTargetRef.current = null
      openerRef.current = null
      const current = document.activeElement
      if (current instanceof HTMLElement && current !== document.body && !cardRef.current?.contains(current)) {
        openerRef.current = current
      }
    }
    if (!isOpen && wasOpen) {
      animateRingRef.current = false
      prevTargetRef.current = null
      anchorRef.current = null
      if (step === undefined && localStep !== defaultStep) {
        setLocalStep(defaultStep)
      }
    }
  }, [isOpen, step, localStep, defaultStep])

  // Resolve the active step (skipping missing targets) and measure its target.
  useBeforePaint(() => {
    if (!isOpen) return

    const valid = getValidIndices()
    if (!valid.length) {
      anchorRef.current = null
      setActive(null)
      setOpen(false)
      return
    }

    let resolvedIndex = valid[0]
    if (valid.includes(rawStep)) {
      resolvedIndex = rawStep
    } else if (directionRef.current >= 0) {
      resolvedIndex = valid.find((i) => i > rawStep) ?? valid[valid.length - 1]
    } else {
      const earlier = valid.filter((i) => i < rawStep)
      resolvedIndex = earlier.length ? earlier[earlier.length - 1] : valid[0]
    }

    if (resolvedIndex !== rawStep) {
      setStep(resolvedIndex)
    }

    const targetEl = steps[resolvedIndex].target.current
    if (!isUsableTarget(targetEl)) {
      anchorRef.current = null
      setActive(null)
      setOpen(false)
      return
    }

    if (prevTargetRef.current !== targetEl) {
      if (prevTargetRef.current !== null) {
        animateRingRef.current = true
        if (ringRef.current) delete ringRef.current.dataset.sync
      }
      prevTargetRef.current = targetEl
      const rect = targetEl.getBoundingClientRect()
      const outOfView =
        rect.top < 16 ||
        rect.bottom > window.innerHeight - 16 ||
        rect.left < 16 ||
        rect.right > window.innerWidth - 16
      if (outOfView) {
        targetEl.scrollIntoView({
          block: 'nearest',
          inline: 'nearest',
          behavior: prefersReduced(targetEl) ? 'auto' : 'smooth',
        })
      }
    }

    anchorRef.current = targetEl
    const box = measureTarget(targetEl)
    const position = valid.indexOf(resolvedIndex) + 1
    setActive((prev) => {
      if (
        prev &&
        prev.index === resolvedIndex &&
        prev.position === position &&
        prev.total === valid.length &&
        prev.targetEl === targetEl &&
        sameBox(prev.box, box)
      ) {
        return prev
      }
      return { index: resolvedIndex, position, total: valid.length, targetEl, box }
    })
  }, [isOpen, rawStep, steps, getValidIndices, setOpen, setStep])

  // Follow scroll and resize only while open, and clean up immediately on close.
  const activeTargetEl = isOpen ? (active?.targetEl ?? null) : null
  useBeforePaint(() => {
    if (!isOpen || !activeTargetEl) return

    function syncInstant() {
      const ring = ringRef.current
      if (!ring || !isUsableTarget(activeTargetEl)) return
      const next = measureTarget(activeTargetEl)
      ring.dataset.sync = 'instant'
      ring.style.top = next.top + 'px'
      ring.style.left = next.left + 'px'
      ring.style.width = next.width + 'px'
      ring.style.height = next.height + 'px'
      ring.style.borderRadius = next.radius + 'px'
    }

    const observer = new ResizeObserver(syncInstant)
    observer.observe(activeTargetEl)
    observer.observe(document.documentElement)
    window.addEventListener('scroll', syncInstant, { capture: true, passive: true })
    window.addEventListener('resize', syncInstant, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', syncInstant, true)
      window.removeEventListener('resize', syncInstant)
    }
  }, [isOpen, activeTargetEl])

  function moveBy(delta: 1 | -1) {
    const valid = getValidIndices()
    if (!valid.length || !active) return
    const currentPos = valid.indexOf(active.index)
    const nextPos = currentPos + delta
    if (nextPos < 0) return
    if (nextPos >= valid.length) {
      if (delta > 0) {
        onFinish?.()
        setOpen(false)
      }
      return
    }
    directionRef.current = delta
    animateRingRef.current = true
    if (ringRef.current) delete ringRef.current.dataset.sync
    if (nextPos === 0 && document.activeElement === backRef.current) {
      nextRef.current?.focus({ preventScroll: true })
    }
    setStep(valid[nextPos])
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target
    if (target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]')) {
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const rtl = event.currentTarget.matches(':dir(rtl)')
      const delta: 1 | -1 = (event.key === 'ArrowRight') !== rtl ? 1 : -1
      const valid = getValidIndices()
      if (!active) return
      const pos = valid.indexOf(active.index)
      const nextPos = pos + delta
      if (nextPos >= 0 && nextPos < valid.length) {
        event.preventDefault()
        moveBy(delta)
      }
    }
  }

  const activeStep = active ? steps[active.index] : null
  const showPopover = Boolean(isOpen && active && activeStep)
  const isFirst = !active || active.position <= 1
  const isLast = !active || active.position >= active.total

  return (
    <>
      {showPopover && active && (
        <Portal.Root asChild>
          <div
            ref={(node) => {
              applyScopedContext(node, active.targetEl)
            }}
            className="iris ir-tour-stage"
            aria-hidden="true"
          >
            <div
              ref={ringRef}
              className="ir-tour-ring"
              data-glide={animateRingRef.current || undefined}
              style={{
                top: active.box.top,
                left: active.box.left,
                width: active.box.width,
                height: active.box.height,
                borderRadius: active.box.radius,
              }}
            />
          </div>
        </Portal.Root>
      )}
      <P.Root open={showPopover} onOpenChange={setOpen} modal={false}>
        <P.Anchor virtualRef={anchorRef} />
        <P.Portal>
          {active && activeStep && (
            <P.Content
              ref={(node) => {
                cardRef.current = node
                applyScopedContext(node, active.targetEl)
              }}
              {...directInput}
              role="dialog"
              aria-label={label}
              aria-describedby={descId}
              side={activeStep.side ?? 'bottom'}
              sideOffset={12}
              collisionPadding={16}
              className="iris ir-float ir-tour-card"
              onKeyDown={handleKeyDown}
              onPointerDownOutside={(event) => {
                const target = event.target
                if (target instanceof Node && openerRef.current?.contains(target)) {
                  event.preventDefault()
                }
              }}
              onOpenAutoFocus={(event) => {
                const doc = cardRef.current?.ownerDocument
                const current = doc?.activeElement
                if (
                  !openerRef.current &&
                  current instanceof HTMLElement &&
                  current !== doc?.body &&
                  !cardRef.current?.contains(current)
                ) {
                  openerRef.current = current
                }
                event.preventDefault()
                nextRef.current?.focus({ preventScroll: true })
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault()
                const opener = openerRef.current
                openerRef.current = null
                const doc = cardRef.current?.ownerDocument ?? document
                const current = doc.activeElement
                if (current && current !== doc.body && !cardRef.current?.contains(current)) return
                if (opener && opener.isConnected) {
                  opener.focus({ preventScroll: true })
                }
              }}
            >
              <div className="ir-tour-head">
                <h3 key={'t-' + active.index} className="ir-tour-title">
                  {activeStep.title}
                </h3>
                <button
                  type="button"
                  {...pressFeedback}
                  className="ir-action ir-tour-skip"
                  onClick={() => setOpen(false)}
                >
                  <span>Skip</span>
                </button>
              </div>
              <div id={descId} key={'c-' + active.index} className="ir-tour-body">
                {activeStep.content}
              </div>
              <div className="ir-tour-foot">
                <span className="ir-value ir-tour-count" aria-live="polite">
                  {active.position} of {active.total}
                </span>
                <div className="ir-tour-actions">
                  <Button ref={backRef} size="small" disabled={isFirst} onClick={() => moveBy(-1)}>
                    Back
                  </Button>
                  <Button ref={nextRef} size="small" variant="primary" onClick={() => moveBy(1)}>
                    {isLast ? 'Done' : 'Next'}
                  </Button>
                </div>
              </div>
            </P.Content>
          )}
        </P.Portal>
      </P.Root>
    </>
  )
}
