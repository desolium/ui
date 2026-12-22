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

const scopedNodes = new WeakMap<HTMLElement, Element | null>()

function setAttrIfChanged(target: HTMLElement, attr: string, value: string | null) {
  if (value) {
    if (target.getAttribute(attr) !== value) target.setAttribute(attr, value)
  } else if (target.hasAttribute(attr)) {
    target.removeAttribute(attr)
  }
}

function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const key = source ?? null
  if (scopedNodes.has(target) && scopedNodes.get(target) === key) return
  scopedNodes.set(target, key)
  setAttrIfChanged(target, 'data-theme', readScopedAttr(source, 'data-theme'))
  setAttrIfChanged(target, 'data-motion', readScopedAttr(source, 'data-motion'))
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

function readUsableRect(el: HTMLElement | null | undefined): DOMRect | null {
  if (!el || !el.isConnected) return null
  const rect = el.getBoundingClientRect()
  return rect.width > 0 || rect.height > 0 ? rect : null
}

function readBaseRadius(el: HTMLElement): number {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el)
  const parsed = style ? parseFloat(style.borderTopLeftRadius) : 0
  return Number.isFinite(parsed) ? parsed : 9
}

function boxFromRect(rect: DOMRect, baseRadius: number): TargetBox {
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

function applyRingBox(ring: HTMLElement, box: TargetBox, prev: TargetBox | null) {
  if (!prev || prev.left !== box.left || prev.top !== box.top) {
    ring.style.transform = `translate3d(${box.left}px, ${box.top}px, 0)`
  }
  if (!prev || prev.width !== box.width) {
    ring.style.width = `${box.width}px`
  }
  if (!prev || prev.height !== box.height) {
    ring.style.height = `${box.height}px`
  }
  if (!prev || prev.radius !== box.radius) {
    ring.style.borderRadius = `${box.radius}px`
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
  const appliedBoxRef = useRef<TargetBox | null>(null)
  const baseRadiusRef = useRef(9)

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

  const getValidTargets = useCallback(() => {
    const valid: { index: number; el: HTMLElement; rect: DOMRect }[] = []
    for (let i = 0; i < steps.length; i++) {
      const el = steps[i].target?.current
      const rect = readUsableRect(el)
      if (el && rect) valid.push({ index: i, el, rect })
    }
    return valid
  }, [steps])

  // Track open transitions: capture opener on open, reset uncontrolled step on close.
  useBeforePaint(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = isOpen
    if (isOpen && !wasOpen) {
      animateRingRef.current = false
      appliedBoxRef.current = null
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
      appliedBoxRef.current = null
      prevTargetRef.current = null
      anchorRef.current = null
      if (step === undefined && localStep !== defaultStep) {
        setLocalStep(defaultStep)
      }
    }
  }, [isOpen, step, localStep, defaultStep])

  // Resolve the active step (skipping missing targets) and measure its target in one pass.
  useBeforePaint(() => {
    if (!isOpen) return

    const valid = getValidTargets()
    if (!valid.length) {
      anchorRef.current = null
      setActive(null)
      setOpen(false)
      return
    }

    let resolvedEntry = valid[0]
    const exact = valid.find((entry) => entry.index === rawStep)
    if (exact) {
      resolvedEntry = exact
    } else if (directionRef.current >= 0) {
      resolvedEntry = valid.find((entry) => entry.index > rawStep) ?? valid[valid.length - 1]
    } else {
      const earlier = valid.filter((entry) => entry.index < rawStep)
      resolvedEntry = earlier.length ? earlier[earlier.length - 1] : valid[0]
    }

    const resolvedIndex = resolvedEntry.index
    if (resolvedIndex !== rawStep) {
      setStep(resolvedIndex)
    }

    const targetEl = resolvedEntry.el
    let rect = resolvedEntry.rect

    if (prevTargetRef.current !== targetEl) {
      if (prevTargetRef.current !== null) {
        animateRingRef.current = true
        if (ringRef.current) delete ringRef.current.dataset.sync
      }
      prevTargetRef.current = targetEl
      baseRadiusRef.current = readBaseRadius(targetEl)
      const outOfView =
        rect.top < 16 ||
        rect.bottom > window.innerHeight - 16 ||
        rect.left < 16 ||
        rect.right > window.innerWidth - 16
      if (outOfView) {
        const reduced = prefersReduced(targetEl)
        targetEl.scrollIntoView({
          block: 'nearest',
          inline: 'nearest',
          behavior: reduced ? 'auto' : 'smooth',
        })
        if (reduced) {
          rect = targetEl.getBoundingClientRect()
        }
      }
    }

    anchorRef.current = targetEl
    const box = boxFromRect(rect, baseRadiusRef.current)
    const position = valid.indexOf(resolvedEntry) + 1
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
  }, [isOpen, rawStep, steps, getValidTargets, setOpen, setStep])

  // Apply the target ring transform/size imperatively so scroll-synced coordinates
  // are never clobbered by unrelated parent re-renders.
  const activeBox = active?.box ?? null
  useBeforePaint(() => {
    if (!isOpen || !activeBox || !ringRef.current) return
    applyRingBox(ringRef.current, activeBox, appliedBoxRef.current)
    appliedBoxRef.current = activeBox
  }, [isOpen, activeBox])

  // Follow scroll and resize at most once per frame while open, and clean up immediately on close.
  const activeTargetEl = isOpen ? (active?.targetEl ?? null) : null
  useBeforePaint(() => {
    if (!isOpen || !activeTargetEl) return

    let rafId = 0
    let needRadius = false

    function flushSyncRing() {
      rafId = 0
      const ring = ringRef.current
      if (!ring) return
      const rect = readUsableRect(activeTargetEl)
      if (!rect || !activeTargetEl) return
      if (needRadius) {
        needRadius = false
        baseRadiusRef.current = readBaseRadius(activeTargetEl)
      }
      const next = boxFromRect(rect, baseRadiusRef.current)
      // Skip no-op notifications (including ResizeObserver's initial fire) so step glides finish.
      if (appliedBoxRef.current && sameBox(appliedBoxRef.current, next)) return
      ring.dataset.sync = 'instant'
      applyRingBox(ring, next, appliedBoxRef.current)
      appliedBoxRef.current = next
    }

    function scheduleScroll() {
      if (!rafId) rafId = window.requestAnimationFrame(flushSyncRing)
    }

    function scheduleResize() {
      needRadius = true
      if (!rafId) rafId = window.requestAnimationFrame(flushSyncRing)
    }

    const observer = new ResizeObserver(scheduleResize)
    observer.observe(activeTargetEl)
    observer.observe(document.documentElement)
    window.addEventListener('scroll', scheduleScroll, { capture: true, passive: true })
    window.addEventListener('resize', scheduleResize, { passive: true })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener('scroll', scheduleScroll, true)
      window.removeEventListener('resize', scheduleResize)
    }
  }, [isOpen, activeTargetEl])

  function moveBy(delta: 1 | -1) {
    const valid = getValidTargets()
    if (!valid.length || !active) return
    const currentPos = valid.findIndex((entry) => entry.index === active.index)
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
    setStep(valid[nextPos].index)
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
      const valid = getValidTargets()
      if (!active) return
      const pos = valid.findIndex((entry) => entry.index === active.index)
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
              ref={(node) => {
                ringRef.current = node
                if (node && !appliedBoxRef.current) {
                  applyRingBox(node, active.box, null)
                  appliedBoxRef.current = active.box
                }
              }}
              className="ir-tour-ring"
              data-glide={animateRingRef.current || undefined}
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
              onEscapeKeyDown={(event) => {
                if (event.defaultPrevented) return
                const opener = openerRef.current
                const doc = cardRef.current?.ownerDocument ?? document
                const current = doc.activeElement
                if (current && current !== doc.body && !cardRef.current?.contains(current)) return
                if (cardRef.current) cardRef.current.dataset.dismissed = ''
                if (opener && opener.isConnected && !opener.matches(':disabled, [aria-disabled=true]')) {
                  openerRef.current = null
                  opener.focus({ preventScroll: true })
                }
              }}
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
