import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import * as Radio from 'radix-ui/radio-group'
import * as Toggle from 'radix-ui/toggle-group'
import Star from 'lucide-react/icons/star'
import Minus from 'lucide-react/icons/minus'
import Plus from 'lucide-react/icons/plus'
import type { Choice, ChoiceProps, SliderProps } from './controls'
import { ActionKey, clamp, useValue, type ControlSize, type ValueProps } from './shared'
import { pressFeedback } from './press'
import { useChoice } from './choice'
import { respond } from './respond'

let reducedQuery: MediaQueryList | null | undefined

function isReducedMotion(element: Element | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion=reduced]')) return true
  if (reducedQuery === undefined) {
    reducedQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
  }
  return reducedQuery?.matches ?? false
}

function moveRadio(event: KeyboardEvent<HTMLDivElement>, upIncreases = false) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const group = event.currentTarget
  const enabled = Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]:enabled'))
  const index = enabled.findIndex((item) => item === event.target)
  if (index < 0) return
  event.preventDefault()
  event.stopPropagation()
  const rtl = group.matches(':dir(rtl)')
  const forward =
    event.key === (upIncreases ? 'ArrowUp' : 'ArrowDown') ||
    (event.key === 'ArrowRight' && !rtl) ||
    (event.key === 'ArrowLeft' && rtl)
  const next =
    event.key === 'Home'
      ? enabled[0]
      : event.key === 'End'
        ? enabled.at(-1)!
        : enabled[(index + (forward ? 1 : -1) + enabled.length) % enabled.length]
  flushSync(() => {
    next.focus()
    if (next.getAttribute('aria-checked') !== 'true') next.click()
  })
}

function moveToggle(event: KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const group = event.currentTarget
  const enabled = Array.from(group.querySelectorAll<HTMLButtonElement>('button:enabled'))
  const index = enabled.findIndex((item) => item === event.target)
  if (index < 0) return
  event.preventDefault()
  event.stopPropagation()
  const step = (event.key === 'ArrowRight') !== group.matches(':dir(rtl)') ? 1 : -1
  const next =
    event.key === 'Home'
      ? enabled[0]
      : event.key === 'End'
        ? enabled.at(-1)!
        : enabled[(index + step + enabled.length) % enabled.length]
  next.focus()
}

export interface RadioGroupProps extends ChoiceProps {
  options: readonly (Choice & { description?: string })[]
}
export function RadioGroup({ label, options, name, disabled, ...props }: RadioGroupProps) {
  const id = useId()
  const { current, change } = useChoice(options, props.value, props.defaultValue, props.onValueChange)
  return (
    <Radio.Root
      className="iris ir-radios"
      aria-label={label}
      name={name}
      disabled={disabled}
      value={current ?? ''}
      onKeyDownCapture={(e) => moveRadio(e)}
      onValueChange={change}
    >
      {options.map((o, i) => {
        const titleId = `${id}-l-${i}`
        const descId = o.description ? `${id}-d-${i}` : undefined
        return (
          <Radio.Item
            {...pressFeedback}
            className="ir-radio"
            key={o.value}
            value={o.value}
            disabled={o.disabled}
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <span className="ir-contact ir-dot" aria-hidden />
            <span className="ir-radio-copy">
              <span id={titleId} className="ir-radio-title">
                {o.label}
              </span>
              {descId && <small id={descId}>{o.description}</small>}
            </span>
            {o.icon && (
              <span className="ir-radio-icon" aria-hidden>
                {o.icon}
              </span>
            )}
          </Radio.Item>
        )
      })}
    </Radio.Root>
  )
}

export interface ToggleGroupProps extends ValueProps<string[]> {
  label: string
  options: readonly Choice[]
  disabled?: boolean
}
export function ToggleGroup({ label, options, disabled, ...props }: ToggleGroupProps) {
  const [value, set] = useValue(props, [])
  return (
    <Toggle.Root
      type="multiple"
      aria-label={label}
      value={value}
      onKeyDownCapture={moveToggle}
      onValueChange={set}
      disabled={disabled}
      className="iris ir-strip ir-toggles"
    >
      {options.map((o) => (
        <Toggle.Item
          {...pressFeedback}
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          aria-label={o.icon ? o.label : undefined}
          title={o.icon ? o.label : undefined}
          data-icon={o.icon ? '' : undefined}
          className="ir-action"
        >
          <span>{o.icon ? <span aria-hidden>{o.icon}</span> : o.label}</span>
        </Toggle.Item>
      ))}
    </Toggle.Root>
  )
}

function decimals(n: number) {
  const [base, exp = '0'] = String(n).split('e')
  return Math.max(0, (base.split('.')[1]?.length ?? 0) - Number(exp))
}

function snapStep(value: number, min: number, max: number, step: number) {
  if (!Number.isFinite(value) || max <= min) return Object.is(min, -0) ? 0 : min
  const clamped = clamp(value, min, max)
  const precision = Math.min(12, Math.max(decimals(min), decimals(step)))
  const at = (n: number) => {
    const v = Number((min + n * step).toFixed(precision))
    return Object.is(v, -0) ? 0 : v
  }
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(clamped), Math.abs(min), step)
  const nearest = Math.round((clamped - min + tolerance) / step)
  const snapped = at(nearest)
  return snapped > max ? at(nearest - 1) : snapped < min ? (Object.is(min, -0) ? 0 : min) : snapped
}

export interface NumberStepperProps extends SliderProps {
  size?: ControlSize
  /** Keep the name for assistive tech only, when a row already shows it. */
  hideLabel?: boolean
}
export function NumberStepper({
  label,
  min = 0,
  max = 100,
  step = 1,
  unit = '',
  name,
  disabled,
  size,
  hideLabel,
  ...props
}: NumberStepperProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const compactRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<'min' | 'max' | null>(null)
  const limitTimerRef = useRef(0)

  const safeMin = Number.isFinite(min) ? min : 0
  const safeMax = Number.isFinite(max) ? max : 100
  const lo = Math.min(safeMin, safeMax)
  const hi = Math.max(safeMin, safeMax)
  const increment = Number.isFinite(step) && step > 0 ? step : 1
  const [value, set] = useValue(props, lo)
  const [draft, edit] = useState<string | null>(null)
  const [limit, setLimit] = useState<'min' | 'max' | null>(null)
  const [notice, setNotice] = useState('')

  const round = (v: number) => snapStep(v, lo, hi, increment)
  const minStep = round(lo)
  const maxStep = round(hi)
  const current = round(value)
  const canDecrease = round(current - increment) < current
  const canIncrease = round(current + increment) > current
  const isInteger = Number.isInteger(increment) && Number.isInteger(lo)

  function formatBound(bound: number) {
    return unit ? `${bound} ${unit}` : String(bound)
  }

  function clearLimit() {
    if (limitTimerRef.current) {
      window.clearTimeout(limitTimerRef.current)
      limitTimerRef.current = 0
    }
    wallRef.current = null
    setLimit((prev) => (prev === null ? prev : null))
    setNotice((prev) => (prev === '' ? prev : ''))
  }

  function hitLimit(side: 'min' | 'max') {
    const rtl = compactRef.current?.matches(':dir(rtl)') ?? false
    const direction = ((side === 'max' ? 1 : -1) * (rtl ? -1 : 1)) as 1 | -1
    respond(compactRef.current, 'edgeX', direction)
    setLimit(side)
    setNotice(
      side === 'min'
        ? `Minimum ${formatBound(minStep)} reached`
        : `Maximum ${formatBound(maxStep)} reached`
    )
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = window.setTimeout(() => {
      setLimit(null)
      setNotice('')
    }, 1200)
  }

  useEffect(() => {
    if (disabled) {
      edit(null)
      if (wallRef.current !== null || limit !== null || notice !== '') clearLimit()
    } else if (current > minStep && current < maxStep) {
      if (wallRef.current !== null || limit !== null || notice !== '') clearLimit()
    }
  }, [disabled, current, minStep, maxStep])

  useEffect(() => () => window.clearTimeout(limitTimerRef.current), [])

  function parseDraft() {
    if (draft === null || !draft.trim()) return null
    const parsed = Number(draft)
    return Number.isFinite(parsed) ? parsed : null
  }

  function commit() {
    const parsed = parseDraft()
    if (parsed !== null) {
      set(round(parsed))
      if (parsed < minStep) {
        wallRef.current = 'min'
        hitLimit('min')
      } else if (parsed > maxStep) {
        wallRef.current = 'max'
        hitLimit('max')
      } else {
        clearLimit()
      }
    }
    edit(null)
  }

  function nudge(delta: number) {
    const base = parseDraft() ?? current
    edit(null)
    const rawNext = base + delta
    const snapped = round(rawNext)
    set(snapped)
    const hit: 'min' | 'max' | null =
      delta < 0 && (rawNext < minStep || (base <= minStep && snapped === minStep))
        ? 'min'
        : delta > 0 && (rawNext > maxStep || (base >= maxStep && snapped === maxStep))
          ? 'max'
          : null
    if (hit) {
      if (wallRef.current !== hit) {
        wallRef.current = hit
        hitLimit(hit)
      }
    } else {
      clearLimit()
    }
  }

  return (
    <div
      className="iris ir-row ir-stepper"
      data-size={size}
      data-bare={hideLabel || undefined}
      data-disabled={disabled || undefined}
    >
      <label className={hideLabel ? 'ir-sr' : 'ir-label ir-stepper-label'} htmlFor={id}>
        {label}
      </label>
      <div ref={compactRef} className="ir-compact" data-limit={limit ?? undefined}>
        <ActionKey
          disabled={disabled || !canDecrease}
          aria-label={'Decrease ' + label}
          onClick={() => nudge(-increment)}
        >
          <Minus size={15} aria-hidden />
        </ActionKey>
        <div
          className="ir-stepper-field"
          data-unit={unit ? '' : undefined}
          onMouseDown={(e) => {
            if (disabled || e.target === inputRef.current) return
            e.preventDefault()
            inputRef.current?.focus()
          }}
        >
          <input
            ref={inputRef}
            id={id}
            type="number"
            inputMode={isInteger ? 'numeric' : 'decimal'}
            name={name}
            min={lo}
            max={hi}
            step={increment}
            disabled={disabled}
            aria-valuetext={unit ? `${current} ${unit}` : undefined}
            value={draft ?? current}
            onChange={(e) => edit(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (draft !== null) {
                  e.preventDefault()
                  e.stopPropagation()
                  edit(null)
                }
                return
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
                return
              }
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                const factor = e.shiftKey ? 10 : 1
                nudge((e.key === 'ArrowUp' ? 1 : -1) * increment * factor)
                return
              }
              if (e.key === 'PageUp' || e.key === 'PageDown') {
                e.preventDefault()
                nudge((e.key === 'PageUp' ? 1 : -1) * increment * 10)
                return
              }
              if (e.key === 'Home' || e.key === 'End') {
                e.preventDefault()
                edit(null)
                const side = e.key === 'Home' ? 'min' : 'max'
                const target = side === 'min' ? minStep : maxStep
                set(target)
                if ((side === 'min' && current <= minStep) || (side === 'max' && current >= maxStep)) {
                  if (wallRef.current !== side) {
                    wallRef.current = side
                    hitLimit(side)
                  }
                } else {
                  clearLimit()
                }
              }
            }}
          />
          {unit && (
            <span className="ir-value ir-stepper-unit" aria-hidden>
              {unit}
            </span>
          )}
        </div>
        <ActionKey
          disabled={disabled || !canIncrease}
          aria-label={'Increase ' + label}
          onClick={() => nudge(increment)}
        >
          <Plus size={15} aria-hidden />
        </ActionKey>
      </div>
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}

export interface RatingProps extends ValueProps<number> {
  label: string
  max?: number
  disabled?: boolean
  name?: string
}
export function Rating({ label, max = 5, disabled, name, ...props }: RatingProps) {
  const count = Number.isFinite(max) ? clamp(Math.floor(max), 1, 10) : 5
  const [raw, set] = useValue(props, 0)
  const [preview, show] = useState<number | null>(null)
  const score = Number.isFinite(raw) ? clamp(Math.round(raw), 0, count) : 0
  const lit = disabled ? score : (preview ?? score)
  const noun = count === 1 ? 'star' : 'stars'

  const rootRef = useRef<HTMLDivElement>(null)
  const starRefs = useRef<(SVGSVGElement | null)[]>([])
  const rippleTimersRef = useRef<number[]>([])
  const pendingChoiceRef = useRef<number | null>(null)
  const pendingTimerRef = useRef(0)

  function stopRipple() {
    for (const id of rippleTimersRef.current) window.clearTimeout(id)
    rippleTimersRef.current = []
  }

  function ripple(targetScore: number) {
    stopRipple()
    if (targetScore <= 0 || isReducedMotion(rootRef.current)) return
    for (let i = 0; i < targetScore; i++) {
      const delay = i * 24
      if (delay === 0) {
        respond(starRefs.current[i], 'pop')
      } else {
        const timer = window.setTimeout(() => respond(starRefs.current[i], 'pop'), delay)
        rippleTimersRef.current.push(timer)
      }
    }
  }

  useEffect(() => {
    if (props.value === undefined) return
    if (pendingChoiceRef.current === score) {
      pendingChoiceRef.current = null
      window.clearTimeout(pendingTimerRef.current)
      ripple(score)
    }
  }, [score])

  useEffect(() => {
    if (disabled) stopRipple()
  }, [disabled])

  useEffect(
    () => () => {
      stopRipple()
      window.clearTimeout(pendingTimerRef.current)
    },
    []
  )

  return (
    <Radio.Root
      ref={rootRef}
      className="iris ir-rating"
      aria-label={label}
      value={score > 0 ? String(score) : ''}
      onKeyDownCapture={(e) => moveRadio(e, true)}
      onValueChange={(v) => {
        const next = Number(v)
        set(next)
        if (props.value === undefined) {
          ripple(next)
        } else {
          pendingChoiceRef.current = next
          window.clearTimeout(pendingTimerRef.current)
          pendingTimerRef.current = window.setTimeout(() => {
            pendingChoiceRef.current = null
          }, 0)
        }
      }}
      disabled={disabled}
      name={name}
      onPointerLeave={() => show(null)}
      onPointerCancel={() => show(null)}
      onKeyDown={() => show(null)}
    >
      {Array.from({ length: count }, (_, i) => (
        <Radio.Item
          key={i}
          {...pressFeedback}
          className="ir-star"
          value={String(i + 1)}
          aria-label={`${i + 1} of ${count} ${noun}`}
          data-lit={i < lit}
          onPointerEnter={(e) => {
            if (!disabled && e.pointerType === 'mouse') show(i + 1)
          }}
        >
          <span className="ir-contact">
            <Star
              ref={(node) => {
                starRefs.current[i] = node
              }}
              size={22}
              aria-hidden
            />
          </span>
        </Radio.Item>
      ))}
    </Radio.Root>
  )
}
