import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import LoaderCircle from 'lucide-react/icons/loader-circle'
import * as RadioGroup from 'radix-ui/radio-group'
import * as SwitchBase from 'radix-ui/switch'
import * as CheckboxBase from 'radix-ui/checkbox'

import { pressFeedback, pulse } from './press'
import { moveChoice, softenSelection, useChoice } from './choice'
import { respond } from './respond'
import { clamp, holdSelection, type ControlSize } from './shared'

// A busy action stays focusable. Stop activation before a child's handler or
// native form submission can run.
function blockBusyClick(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault()
  event.stopPropagation()
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'small' | 'medium' | 'icon' | 'icon-small'
  loading?: boolean
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'medium',
    loading,
    disabled,
    children,
    className = '',
    type = 'button',
    ...props
  },
  ref
) {
  const nodeRef = useRef<HTMLButtonElement | null>(null)
  const wasLoading = useRef(Boolean(loading))

  useEffect(() => {
    const prev = wasLoading.current
    wasLoading.current = Boolean(loading)
    if (prev && !loading && !disabled) respond(nodeRef.current, 'glow')
  }, [loading, disabled])

  const setRef = useCallback(
    (node: HTMLButtonElement | null) => {
      nodeRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  return (
    <button
      ref={setRef}
      {...props}
      type={type}
      aria-busy={loading || props['aria-busy']}
      disabled={disabled}
      aria-disabled={loading || props['aria-disabled']}
      className={className ? 'iris ir-btn ' + className : 'iris ir-btn'}
      onPointerDownCapture={(event) => {
        if (!loading) pressFeedback.onPointerDownCapture(event)
        props.onPointerDownCapture?.(event)
      }}
      onKeyDownCapture={(event) => {
        if (!loading) pressFeedback.onKeyDownCapture(event)
        props.onKeyDownCapture?.(event)
      }}
      onKeyUpCapture={(event) => {
        pressFeedback.onKeyUpCapture(event)
        props.onKeyUpCapture?.(event)
      }}
      onClickCapture={
        loading
          ? blockBusyClick
          : (event) => {
              pressFeedback.onClickCapture(event)
              props.onClickCapture?.(event)
            }
      }
      data-variant={variant}
      data-size={size}
    >
      <span className="ir-btn-content">
        {loading && <LoaderCircle size={16} className="ir-loader" aria-hidden />}
        {loading && size.startsWith('icon') ? <span className="ir-sr">{children}</span> : children}
      </span>
    </button>
  )
})

export interface Choice {
  value: string
  label: string
  icon?: ReactNode
  disabled?: boolean
}
export interface ChoiceProps {
  label: string
  options: readonly Choice[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  name?: string
}

export interface SegmentedControlProps extends ChoiceProps {
  size?: ControlSize
  /** Hug the labels instead of filling the parent. */
  fit?: boolean
  /** Show only the icons. Each label stays available as a name and a tooltip. */
  iconOnly?: boolean
}
export function SegmentedControl({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  disabled,
  name,
  size = 'medium',
  fit,
  iconOnly,
}: SegmentedControlProps) {
  const { current, index, change } = useChoice(options, value, defaultValue, onValueChange)
  if (!options.length) return null
  return (
    <RadioGroup.Root
      className="iris ir-segment"
      data-size={size}
      data-fit={fit || iconOnly || undefined}
      data-icon-only={iconOnly || undefined}
      name={name}
      disabled={disabled}
      aria-label={label}
      value={current ?? ''}
      orientation="horizontal"
      onKeyDownCapture={moveChoice}
      onValueChange={change}
      style={{ '--items': options.length, '--index': index } as CSSProperties}
    >
      {index >= 0 && (
        <span aria-hidden className="ir-glide" onTransitionRun={softenSelection}>
          <i />
        </span>
      )}
      {options.map((o) => (
        <RadioGroup.Item
          key={o.value}
          disabled={o.disabled}
          value={o.value}
          title={iconOnly && o.icon ? o.label : undefined}
          {...pressFeedback}
        >
          {o.icon && (
            <span aria-hidden className="ir-segment-icon">
              {o.icon}
            </span>
          )}
          <span className={iconOnly && o.icon ? 'ir-sr' : 'ir-segment-label'}>{o.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}

export interface SwitchProps {
  label: string
  icon?: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  name?: string
}
export function Switch({ label, icon, onCheckedChange, ...props }: SwitchProps) {
  const id = useId()
  const thumbRef = useRef<HTMLSpanElement>(null)
  const pendingRef = useRef<boolean | null>(null)
  const clearTimerRef = useRef(0)

  useEffect(() => {
    if (props.checked === undefined) return
    if (pendingRef.current === props.checked) {
      pendingRef.current = null
      window.clearTimeout(clearTimerRef.current)
      respond(thumbRef.current, 'glow')
    }
  }, [props.checked])

  useEffect(() => () => window.clearTimeout(clearTimerRef.current), [])

  return (
    <label
      htmlFor={id}
      {...pressFeedback}
      className="iris ir-row ir-choice"
      data-disabled={props.disabled || undefined}
    >
      <span className="ir-label">
        {icon}
        {label}
      </span>
      <SwitchBase.Root
        {...props}
        id={id}
        className="ir-switch"
        aria-label={label}
        onCheckedChange={(next) => {
          if (props.checked === undefined) {
            respond(thumbRef.current, 'glow')
          } else {
            pendingRef.current = next
            window.clearTimeout(clearTimerRef.current)
            clearTimerRef.current = window.setTimeout(() => {
              pendingRef.current = null
            }, 0)
          }
          onCheckedChange?.(next)
        }}
      >
        <SwitchBase.Thumb ref={thumbRef} />
      </SwitchBase.Root>
    </label>
  )
}

export interface CheckboxProps extends Omit<SwitchProps, 'icon' | 'checked' | 'defaultChecked'> {
  checked?: boolean | 'indeterminate'
  defaultChecked?: boolean | 'indeterminate'
}
export function Checkbox({ label, onCheckedChange, ...props }: CheckboxProps) {
  const id = useId()
  const boxRef = useRef<HTMLButtonElement>(null)
  const pendingRef = useRef(false)
  const clearTimerRef = useRef(0)

  useEffect(() => {
    if (props.checked === undefined) return
    if (pendingRef.current && props.checked === true) {
      pendingRef.current = false
      window.clearTimeout(clearTimerRef.current)
      respond(boxRef.current, 'pop')
    }
  }, [props.checked])

  useEffect(() => () => window.clearTimeout(clearTimerRef.current), [])

  return (
    <label
      htmlFor={id}
      {...pressFeedback}
      className="iris ir-label ir-choice"
      data-disabled={props.disabled || undefined}
    >
      <CheckboxBase.Root
        {...props}
        ref={boxRef}
        id={id}
        aria-label={label}
        onCheckedChange={(v) => {
          const next = v === true
          if (next) {
            if (props.checked === undefined) {
              respond(boxRef.current, 'pop')
            } else {
              pendingRef.current = true
              window.clearTimeout(clearTimerRef.current)
              clearTimerRef.current = window.setTimeout(() => {
                pendingRef.current = false
              }, 0)
            }
          }
          onCheckedChange?.(next)
        }}
        className="ir-check"
      >
        <CheckboxBase.Indicator forceMount>
          <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path
              pathLength="1"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 8 6.5 11.5 13 4.75"
            />
            <path pathLength="1" stroke="currentColor" strokeLinecap="round" d="M3.5 8h9" />
          </svg>
        </CheckboxBase.Indicator>
      </CheckboxBase.Root>
      <span>{label}</span>
    </label>
  )
}

export interface SliderProps {
  label: string
  value?: number
  defaultValue?: number
  onValueChange?: (value: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  disabled?: boolean
  name?: string
}
function decimalPlaces(n: number) {
  const [base, exponent = '0'] = String(n).split('e')
  return (base.split('.')[1]?.length ?? 0) - Number(exponent)
}

// Match the native range when a supplied value falls between steps. Preserve
// the minimum's decimal places as well as the step's (e.g. 0.05 + n × 0.1).
function sliderValue(value: number, min: number, max: number, step: number) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || !Number.isFinite(value)) {
    return Number.isFinite(min) ? min : 0
  }
  const clamped = Math.min(max, Math.max(min, value))
  const index = (clamped - min) / step
  if (Number.isInteger(index)) return Object.is(clamped, -0) ? 0 : clamped
  const precision = Math.min(100, Math.max(0, decimalPlaces(min), decimalPlaces(step)))
  const at = (n: number) => {
    const v = Number((min + n * step).toFixed(precision))
    return Object.is(v, -0) ? 0 : v
  }
  // Subtraction can put an exact midpoint just below the half-step.
  const tolerance = Number.EPSILON * Math.max(Math.abs(clamped), Math.abs(min), step)
  const nearest = Math.round((clamped - min + tolerance) / step)
  const snapped = at(nearest)
  return snapped > max ? at(nearest - 1) : snapped
}

export function Slider({
  label,
  value,
  defaultValue,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  unit = '',
  ...props
}: SliderProps) {
  const id = useId()
  const safeMin = Number.isFinite(min) ? min : 0
  const safeMax = Number.isFinite(max) ? max : 100
  const [local, setLocal] = useState(defaultValue ?? safeMin)
  const [limit, setLimit] = useState<'min' | 'max' | null>(null)
  const [notice, setNotice] = useState('')
  const increment = step > 0 && Number.isFinite(step) ? step : 1
  const current = sliderValue(value ?? local, safeMin, safeMax, increment)
  const low = sliderValue(safeMin, safeMin, safeMax, increment)
  const high = sliderValue(safeMax, safeMin, safeMax, increment)
  const position = clamp(safeMax > safeMin ? (current - safeMin) / (safeMax - safeMin) : 0, 0, 1)

  const valueRef = useRef<HTMLSpanElement>(null)
  const minEndRef = useRef<HTMLSpanElement>(null)
  const maxEndRef = useRef<HTMLSpanElement>(null)
  const atEnd = (v: number): 'min' | 'max' | null =>
    safeMax <= safeMin ? null : v <= low ? 'min' : v >= high ? 'max' : null
  const wallRef = useRef<'min' | 'max' | null>(null)
  const noticeTimerRef = useRef(0)

  function clearEnd() {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current)
      noticeTimerRef.current = 0
    }
    setLimit((prev) => (prev === null ? prev : null))
    setNotice((prev) => (prev === '' ? prev : ''))
  }

  function hitEnd(side: 'min' | 'max', val: number) {
    respond(side === 'min' ? minEndRef.current : maxEndRef.current, 'glow')
    respond(valueRef.current, 'pop')
    setLimit(side)
    setNotice(side === 'min' ? `Minimum reached, ${val}${unit}` : `Maximum reached, ${val}${unit}`)
    window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), 1200)
  }

  useEffect(() => {
    const end = atEnd(current)
    if (props.disabled || !end) {
      if (wallRef.current !== null || limit !== null || notice !== '') {
        wallRef.current = null
        clearEnd()
      }
    } else if (limit && end !== limit) {
      clearEnd()
    }
  }, [current, low, high, props.disabled])

  useEffect(() => () => window.clearTimeout(noticeTimerRef.current), [])

  const shownLimit = !props.disabled && limit && atEnd(current) === limit ? limit : null

  return (
    <div
      className="iris ir-slider"
      data-disabled={props.disabled || undefined}
      data-limit={shownLimit ?? undefined}
    >
      <div className="ir-row">
        <label htmlFor={id}>{label}</label>
        <span ref={valueRef} className="ir-value">
          {current}
          {unit}
        </span>
      </div>
      <div className="ir-rail" style={{ '--position': position } as CSSProperties}>
        <span ref={minEndRef} className="ir-slider-end" data-end="min" aria-hidden />
        <span ref={maxEndRef} className="ir-slider-end" data-end="max" aria-hidden />
        <span className="ir-track" aria-hidden />
        <input
          {...props}
          id={id}
          type="range"
          min={safeMin}
          max={safeMax}
          step={increment}
          value={current}
          aria-valuetext={current + unit}
          onPointerDownCapture={(e) => {
            if (!props.disabled && e.button === 0 && e.isPrimary !== false) {
              holdSelection(e.currentTarget)
            }
            pressFeedback.onPointerDownCapture(e)
          }}
          onKeyDownCapture={(e) => {
            if (!e.repeat && /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(e.key)) {
              pulse(e.currentTarget)
              if (safeMax > safeMin && !props.disabled) {
                const rtl = e.currentTarget.matches(':dir(rtl)')
                const towardMin =
                  e.key === 'ArrowDown' ||
                  e.key === 'PageDown' ||
                  e.key === 'Home' ||
                  (e.key === 'ArrowLeft' && !rtl) ||
                  (e.key === 'ArrowRight' && rtl)
                const towardMax =
                  e.key === 'ArrowUp' ||
                  e.key === 'PageUp' ||
                  e.key === 'End' ||
                  (e.key === 'ArrowRight' && !rtl) ||
                  (e.key === 'ArrowLeft' && rtl)
                if (towardMin && current <= low) {
                  if (wallRef.current !== 'min') {
                    wallRef.current = 'min'
                    hitEnd('min', current)
                  }
                } else if (towardMax && current >= high) {
                  if (wallRef.current !== 'max') {
                    wallRef.current = 'max'
                    hitEnd('max', current)
                  }
                }
              }
            }
          }}
          onChange={(e) => {
            const next = e.currentTarget.valueAsNumber
            if (!Number.isFinite(next) || Object.is(next, current)) return
            if (value === undefined) setLocal(next)
            onValueChange?.(next)
            const hit = atEnd(next)
            if (hit) {
              if (wallRef.current !== hit) {
                wallRef.current = hit
                hitEnd(hit, next)
              }
            } else {
              wallRef.current = null
              clearEnd()
            }
          }}
        />
      </div>
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}
