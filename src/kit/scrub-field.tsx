import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, holdSelection, useValue, type ValueProps } from './shared'

export interface ScrubFieldProps extends ValueProps<number> {
  label: string
  min?: number
  max?: number
  step?: number
  unit?: string
  icon?: ReactNode
  disabled?: boolean
  name?: string
}

interface DragState {
  pointerId: number
  startX: number
  lastX: number
  accum: number
  value: number
  startValue: number
  moved: boolean
  rtl: boolean
  captured: boolean
  hitWall: 'min' | 'max' | null
}

function decimalPlaces(n: number) {
  if (!Number.isFinite(n)) return 0
  const [base, exponent = '0'] = String(n).split('e')
  return Math.max(0, (base.split('.')[1]?.length ?? 0) - Number(exponent))
}

export function ScrubField({
  label,
  min,
  max,
  step = 1,
  unit = '',
  icon,
  disabled,
  name,
  ...props
}: ScrubFieldProps) {
  const low = min !== undefined && Number.isFinite(min) ? min : -Infinity
  const high = max !== undefined && Number.isFinite(max) ? max : Infinity
  const upper = high >= low ? high : low
  const increment = Number.isFinite(step) && step > 0 ? step : 1
  const fallback = clamp(0, low, upper)

  const [raw, setValue] = useValue(props, fallback)
  const [draft, setDraft] = useState<string | null>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const [limit, setLimit] = useState<'min' | 'max' | null>(null)
  const [notice, setNotice] = useState('')

  const fieldRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const escapeRef = useRef<AbortController | null>(null)
  const rafRef = useRef(0)
  const pendingDragRef = useRef<{ value: number; hit: 'min' | 'max' | null } | null>(null)
  const selectOnMouseUpRef = useRef(false)
  const wallRef = useRef<'min' | 'max' | null>(null)
  const limitTimerRef = useRef(0)
  const setValueRef = useRef(setValue)
  setValueRef.current = setValue

  function clean(value: number, places: number) {
    const bounded = clamp(value, low, upper)
    const rounded = Number(bounded.toFixed(Math.min(8, Math.max(0, places))))
    return Object.is(rounded, -0) ? 0 : rounded
  }

  const current = Number.isFinite(raw) ? clean(raw, decimalPlaces(raw)) : fallback

  function formatBound(bound: number) {
    return unit ? `${bound}${unit}` : String(bound)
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
    const rtl = fieldRef.current?.matches(':dir(rtl)') ?? false
    const direction = ((side === 'max' ? 1 : -1) * (rtl ? -1 : 1)) as 1 | -1
    respond(fieldRef.current, 'edgeX', direction)
    setLimit(side)
    setNotice(
      side === 'min'
        ? `Minimum ${formatBound(low)} reached`
        : `Maximum ${formatBound(upper)} reached`
    )
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = window.setTimeout(() => {
      setLimit(null)
      setNotice('')
    }, 1200)
  }

  function parseRawDraft(text: string): number | null {
    let cleaned = text.trim()
    if (unit && cleaned.toLowerCase().endsWith(unit.toLowerCase())) {
      cleaned = cleaned.slice(0, -unit.length).trim()
    }
    if (!cleaned) return null
    const parsed = Number(cleaned)
    return Number.isFinite(parsed) ? parsed : null
  }

  function parseDraft(text: string): number | null {
    const parsed = parseRawDraft(text)
    if (parsed === null) return null
    return clean(parsed, decimalPlaces(parsed))
  }

  function commitDraft() {
    if (draft === null) return current
    const rawParsed = parseRawDraft(draft)
    const trimmed = draft.trim()
    setDraft(null)
    if (rawParsed !== null) {
      const next = clean(rawParsed, decimalPlaces(rawParsed))
      setValue(next)
      if (Number.isFinite(low) && rawParsed < low) {
        wallRef.current = 'min'
        hitLimit('min')
      } else if (Number.isFinite(upper) && rawParsed > upper) {
        wallRef.current = 'max'
        hitLimit('max')
      } else {
        clearLimit()
      }
      return next
    }
    if (trimmed) {
      respond(fieldRef.current, 'refuse')
      setLimit(null)
      setNotice(`Invalid number, restored ${formatBound(current)}`)
      window.clearTimeout(limitTimerRef.current)
      limitTimerRef.current = window.setTimeout(() => setNotice(''), 1200)
    }
    return current
  }

  const applyLimitRef = useRef<(next: number, hit: 'min' | 'max' | null) => void>(() => {})
  applyLimitRef.current = (next, hit) => {
    if (hit) {
      if (wallRef.current !== hit) {
        wallRef.current = hit
        hitLimit(hit)
      }
    } else if (next > low && next < upper) {
      if (wallRef.current !== null || limit !== null || notice !== '') clearLimit()
    }
  }

  function flushDragFrame() {
    rafRef.current = 0
    const pending = pendingDragRef.current
    if (!pending) return
    pendingDragRef.current = null
    setValueRef.current(pending.value)
    applyLimitRef.current(pending.value, pending.hit)
    rafRef.current = window.requestAnimationFrame(flushDragFrame)
  }

  function emitDrag(next: number, hit: 'min' | 'max' | null) {
    if (rafRef.current === 0) {
      pendingDragRef.current = null
      setValueRef.current(next)
      applyLimitRef.current(next, hit)
      rafRef.current = window.requestAnimationFrame(flushDragFrame)
    } else {
      pendingDragRef.current = { value: next, hit }
    }
  }

  function endDrag(flush = false) {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    const pending = pendingDragRef.current
    pendingDragRef.current = null
    if (flush && pending) {
      setValueRef.current(pending.value)
      applyLimitRef.current(pending.value, pending.hit)
    }
    escapeRef.current?.abort()
    escapeRef.current = null
    dragRef.current = null
    setScrubbing(false)
  }

  useEffect(() => {
    if (!disabled) return
    endDrag(false)
    setDraft(null)
    if (wallRef.current !== null || limit !== null || notice !== '') clearLimit()
  }, [disabled])

  useEffect(() => {
    if (current > low && current < upper && (wallRef.current !== null || limit !== null || notice !== '')) {
      clearLimit()
    }
  }, [current, low, upper])

  useEffect(
    () => () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
      escapeRef.current?.abort()
      window.clearTimeout(limitTimerRef.current)
    },
    []
  )

  function handlePointerDown(event: PointerEvent<HTMLSpanElement>) {
    if (disabled || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    holdSelection(event.currentTarget)
    const base = commitDraft()
    let captured = false
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
      captured = true
    } catch {
      // Synthetic pointer events without an active pointer still track within the handle.
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      accum: 0,
      value: base,
      startValue: base,
      moved: false,
      rtl: event.currentTarget.matches(':dir(rtl)'),
      captured,
      hitWall: null,
    }
    escapeRef.current?.abort()
    const controller = new AbortController()
    escapeRef.current = controller
    const handle = event.currentTarget
    window.addEventListener('blur', () => endDrag(false), { signal: controller.signal })
    window.addEventListener(
      'keydown',
      (keyEvent) => {
        if (keyEvent.key !== 'Escape' || !dragRef.current) return
        keyEvent.preventDefault()
        const { pointerId, startValue } = dragRef.current
        endDrag(false)
        setValueRef.current(startValue)
        clearLimit()
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
      },
      { capture: true, signal: controller.signal }
    )
  }

  function handlePointerMove(event: PointerEvent<HTMLSpanElement>) {
    const drag = dragRef.current
    if (!drag || !event.isPrimary || event.pointerId !== drag.pointerId) return
    if (drag.captured && !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const dx = (event.clientX - drag.lastX) * (drag.rtl ? -1 : 1)
    drag.lastX = event.clientX
    if (!drag.moved) {
      if (Math.abs(event.clientX - drag.startX) < 2) return
      drag.moved = true
      setScrubbing(true)
    }
    drag.accum += dx / 2
    const steps = Math.trunc(drag.accum)
    if (!steps) return
    drag.accum -= steps
    const multiplier = event.shiftKey ? 10 : event.altKey ? 0.1 : 1
    const places = Math.max(decimalPlaces(drag.value), decimalPlaces(increment) + (multiplier < 1 ? 1 : 0))
    const rawNext = drag.value + steps * increment * multiplier
    const next = clean(rawNext, places)
    const hit: 'min' | 'max' | null =
      steps < 0 && Number.isFinite(low) && (rawNext < low || (drag.value <= low && next === low))
        ? 'min'
        : steps > 0 && Number.isFinite(upper) && (rawNext > upper || (drag.value >= upper && next === upper))
          ? 'max'
          : null
    const changed = next !== drag.value
    if (changed) {
      drag.value = next
    } else {
      drag.accum = 0
    }
    const newHit = hit && drag.hitWall !== hit ? hit : null
    if (hit) {
      drag.hitWall = hit
    } else if (next > low && next < upper) {
      drag.hitWall = null
    }
    if (changed || newHit) {
      emitDrag(next, hit)
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLSpanElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    const moved = drag.moved
    endDrag(true)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!moved) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLSpanElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    endDrag(false)
    setValue(drag.startValue)
    clearLimit()
  }

  function stepBy(direction: number, multiplier: number) {
    const base = draft !== null ? (parseDraft(draft) ?? current) : current
    const places = Math.max(decimalPlaces(base), decimalPlaces(increment) + (multiplier < 1 ? 1 : 0))
    const rawNext = base + direction * increment * multiplier
    const next = clean(rawNext, places)
    setDraft(null)
    setValue(next)
    const hit: 'min' | 'max' | null =
      direction < 0 && Number.isFinite(low) && (rawNext < low || (base <= low && next === low))
        ? 'min'
        : direction > 0 && Number.isFinite(upper) && (rawNext > upper || (base >= upper && next === upper))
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

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled || event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commitDraft()
      event.currentTarget.select()
      return
    }
    if (event.key === 'Escape') {
      if (draft !== null) {
        event.preventDefault()
        event.stopPropagation()
        setDraft(null)
      }
      return
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const multiplier = event.shiftKey ? 10 : event.altKey ? 0.1 : 1
      stepBy(event.key === 'ArrowUp' ? 1 : -1, multiplier)
      return
    }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      stepBy(event.key === 'PageUp' ? 1 : -1, 10)
      return
    }
    if (event.key === 'Home' && draft === null && Number.isFinite(low)) {
      event.preventDefault()
      setValue(low)
      if (current <= low) {
        if (wallRef.current !== 'min') {
          wallRef.current = 'min'
          hitLimit('min')
        }
      } else {
        clearLimit()
      }
      return
    }
    if (event.key === 'End' && draft === null && Number.isFinite(upper)) {
      event.preventDefault()
      setValue(upper)
      if (current >= upper) {
        if (wallRef.current !== 'max') {
          wallRef.current = 'max'
          hitLimit('max')
        }
      } else {
        clearLimit()
      }
    }
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    event.currentTarget.select()
  }

  function handleMouseDown(event: MouseEvent<HTMLInputElement>) {
    if (document.activeElement !== event.currentTarget) {
      selectOnMouseUpRef.current = true
    }
  }

  function handleMouseUp(event: MouseEvent<HTMLInputElement>) {
    if (!selectOnMouseUpRef.current) return
    selectOnMouseUpRef.current = false
    event.preventDefault()
  }

  return (
    <div
      ref={fieldRef}
      className="iris ir-scrub-field"
      data-scrubbing={scrubbing || undefined}
      data-disabled={disabled || undefined}
      data-limit={limit ?? undefined}
    >
      <span
        className="ir-scrub-field-handle"
        title={label}
        aria-hidden
        {...pressFeedback}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={() => endDrag(true)}
      >
        <span className="ir-scrub-field-glyph">{icon ?? label}</span>
      </span>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        role="spinbutton"
        className="ir-scrub-field-input"
        aria-label={label}
        aria-valuenow={current}
        aria-valuemin={Number.isFinite(low) ? low : undefined}
        aria-valuemax={Number.isFinite(upper) ? upper : undefined}
        aria-valuetext={unit ? current + unit : undefined}
        name={name}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        value={draft ?? String(current)}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onFocus={handleFocus}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onBlur={() => {
          selectOnMouseUpRef.current = false
          commitDraft()
        }}
        onKeyDown={handleKeyDown}
      />
      {unit && (
        <span
          className="ir-scrub-field-unit"
          aria-hidden
          onClick={() => {
            if (!disabled) inputRef.current?.focus()
          }}
        >
          {unit}
        </span>
      )}
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}
