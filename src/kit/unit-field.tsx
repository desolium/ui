import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import * as Base from 'radix-ui/select'
import ChevronDown from 'lucide-react/icons/chevron-down'
import CircleAlert from 'lucide-react/icons/circle-alert'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, holdSelection, type ControlSize, type ValueProps } from './shared'

export interface UnitValue {
  amount: number | null
  unit: string
}

export interface UnitOption {
  value: string
  label?: string
  min?: number
  max?: number
  step?: number
}

export interface UnitFieldProps extends ValueProps<UnitValue> {
  label: string
  units?: readonly (string | UnitOption)[]
  min?: number
  max?: number
  step?: number
  allowAuto?: boolean
  scrub?: boolean
  size?: ControlSize
  placeholder?: string
  hint?: string
  error?: string
  id?: string
  name?: string
  disabled?: boolean
  readOnly?: boolean
  className?: string
}

interface NormalizedUnit {
  value: string
  label: string
  min: number
  max: number
  step: number
}

interface DragState {
  pointerId: number
  startX: number
  lastX: number
  accum: number
  amount: number
  fromAuto: boolean
  unit: NormalizedUnit
  startValue: UnitValue
  moved: boolean
  rtl: boolean
  captured: boolean
  hitWall: 'min' | 'max' | null
  multiplier: number
  rafId: number
  releaseSelection: (() => void) | null
}

const DEFAULT_UNITS: readonly string[] = ['px', '%', 'rem', 'em']
const AUTO_TOKEN = '\0auto'

function decimalPlaces(n: number) {
  if (!Number.isFinite(n)) return 0
  const [base, exponent = '0'] = String(n).split('e')
  return Math.max(0, (base.split('.')[1]?.length ?? 0) - Number(exponent))
}

function cleanNumber(value: number, low: number, high: number, places: number) {
  const bounded = clamp(value, low, high)
  const rounded = Number(bounded.toFixed(Math.min(8, Math.max(0, places))))
  return Object.is(rounded, -0) ? 0 : rounded
}

function normalizeUnits(
  raw: readonly (string | UnitOption)[] | undefined,
  baseMin: number,
  baseMax: number,
  baseStep: number
): NormalizedUnit[] {
  const source = raw && raw.length > 0 ? raw : DEFAULT_UNITS
  const seen = new Set<string>()
  const list: NormalizedUnit[] = []
  for (const entry of source) {
    const opt: UnitOption = typeof entry === 'string' ? { value: entry } : entry
    if (!opt.value || seen.has(opt.value)) continue
    seen.add(opt.value)
    const low = opt.min !== undefined && Number.isFinite(opt.min) ? opt.min : baseMin
    const rawHigh = opt.max !== undefined && Number.isFinite(opt.max) ? opt.max : baseMax
    const high = rawHigh >= low ? rawHigh : low
    const inc = opt.step !== undefined && Number.isFinite(opt.step) && opt.step > 0 ? opt.step : baseStep
    list.push({
      value: opt.value,
      label: opt.label ?? opt.value,
      min: low,
      max: high,
      step: inc,
    })
  }
  if (list.length === 0) {
    list.push({ value: 'px', label: 'px', min: baseMin, max: baseMax, step: baseStep })
  }
  return list
}

export function UnitField({
  label,
  value,
  defaultValue,
  onValueChange,
  units,
  min,
  max,
  step = 1,
  allowAuto = false,
  scrub = true,
  size = 'medium',
  placeholder,
  hint,
  error,
  id: givenId,
  name,
  disabled,
  readOnly,
  className = '',
}: UnitFieldProps) {
  const fallbackId = useId()
  const id = givenId ?? fallbackId

  const baseLow = min !== undefined && Number.isFinite(min) ? min : -Infinity
  const baseRawHigh = max !== undefined && Number.isFinite(max) ? max : Infinity
  const baseHigh = baseRawHigh >= baseLow ? baseRawHigh : baseLow
  const baseStep = Number.isFinite(step) && step > 0 ? step : 1

  const options = useMemo(
    () => normalizeUnits(units, baseLow, baseHigh, baseStep),
    [units, baseLow, baseHigh, baseStep]
  )

  const [local, setLocal] = useState<UnitValue>(() => {
    const first = options[0]
    if (defaultValue) {
      const target = options.find((u) => u.value === defaultValue.unit) ?? first
      const amount =
        defaultValue.amount === null
          ? allowAuto
            ? null
            : clamp(0, target.min, target.max)
          : Number.isFinite(defaultValue.amount)
            ? cleanNumber(defaultValue.amount, target.min, target.max, decimalPlaces(defaultValue.amount))
            : clamp(0, target.min, target.max)
      return { amount, unit: defaultValue.unit || target.value }
    }
    return { amount: clamp(0, first.min, first.max), unit: first.value }
  })
  const raw = value ?? local

  const activeUnit = useMemo(
    () => options.find((u) => u.value === raw.unit) ?? {
      value: raw.unit || options[0].value,
      label: raw.unit || options[0].label,
      min: baseLow,
      max: baseHigh,
      step: baseStep,
    },
    [options, raw.unit, baseLow, baseHigh, baseStep]
  )

  const isAuto = allowAuto && raw.amount === null
  const currentAmount = isAuto
    ? null
    : Number.isFinite(raw.amount)
      ? cleanNumber(raw.amount as number, activeUnit.min, activeUnit.max, decimalPlaces(raw.amount as number))
      : clamp(0, activeUnit.min, activeUnit.max)

  const current: UnitValue = { amount: currentAmount, unit: activeUnit.value }

  const [draft, setDraft] = useState<string | null>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [limit, setLimit] = useState<'min' | 'max' | null>(null)
  const [notice, setNotice] = useState('')

  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const escapeRef = useRef<AbortController | null>(null)
  const selectOnMouseUpRef = useRef(false)
  const wallRef = useRef<'min' | 'max' | null>(null)
  const limitTimerRef = useRef(0)
  const lastAmountRef = useRef<number>(
    currentAmount ?? clamp(0, activeUnit.min, activeUnit.max)
  )
  const prevErrorRef = useRef(error)

  if (currentAmount !== null) {
    lastAmountRef.current = currentAmount
  }

  function emit(next: UnitValue) {
    if (Object.is(current.amount, next.amount) && current.unit === next.unit) return
    if (value === undefined) setLocal(next)
    onValueChange?.(next)
  }

  const emitRef = useRef(emit)
  emitRef.current = emit

  function formatDisplay(amount: number, unit: string) {
    return `${amount}${unit}`
  }

  function clearLimit() {
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = 0
    wallRef.current = null
    setLimit(null)
    setNotice('')
  }

  function hitLimit(side: 'min' | 'max', targetUnit: NormalizedUnit = activeUnit) {
    const rtl = boxRef.current?.matches(':dir(rtl)') ?? false
    const direction = ((side === 'max' ? 1 : -1) * (rtl ? -1 : 1)) as 1 | -1
    respond(boxRef.current, 'edgeX', direction)
    setLimit(side)
    const bound = side === 'min' ? targetUnit.min : targetUnit.max
    setNotice(
      side === 'min'
        ? `Minimum ${formatDisplay(bound, targetUnit.label)} reached`
        : `Maximum ${formatDisplay(bound, targetUnit.label)} reached`
    )
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = window.setTimeout(() => {
      setLimit(null)
      setNotice('')
    }, 1200)
  }

  function refuseText(message: string) {
    respond(boxRef.current, 'refuse')
    setLimit(null)
    setNotice(message)
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = window.setTimeout(() => setNotice(''), 1200)
  }

  function parseDraft(text: string): { kind: 'auto' } | { kind: 'number'; amount: number; unit: NormalizedUnit } | { kind: 'empty' } | { kind: 'invalid' } {
    const trimmed = text.trim()
    if (!trimmed) return { kind: 'empty' }
    if (allowAuto && trimmed.toLowerCase() === 'auto') return { kind: 'auto' }

    // Match optional trailing unit against configured values and labels (longest first so "rem" beats "em").
    const suffixes: { token: string; unit: NormalizedUnit }[] = []
    for (const candidate of options) {
      suffixes.push({ token: candidate.value, unit: candidate })
      if (candidate.label !== candidate.value) {
        suffixes.push({ token: candidate.label, unit: candidate })
      }
    }
    suffixes.sort((a, b) => b.token.length - a.token.length)

    let matchedUnit = activeUnit
    let numericPart = trimmed
    const lower = trimmed.toLowerCase()
    for (const { token, unit: candidate } of suffixes) {
      if (lower.endsWith(token.toLowerCase()) && lower.length > token.length) {
        const before = trimmed.slice(0, -token.length).trim()
        if (before && Number.isFinite(Number(before))) {
          matchedUnit = candidate
          numericPart = before
          break
        }
      }
    }
    const parsed = Number(numericPart)
    if (!Number.isFinite(parsed)) return { kind: 'invalid' }
    return { kind: 'number', amount: parsed, unit: matchedUnit }
  }

  function commitDraft(): UnitValue {
    if (draft === null) return current
    const parsed = parseDraft(draft)
    setDraft(null)

    if (parsed.kind === 'auto') {
      clearLimit()
      const next: UnitValue = { amount: null, unit: current.unit }
      emit(next)
      return next
    }
    if (parsed.kind === 'empty') {
      if (allowAuto) {
        clearLimit()
        const next: UnitValue = { amount: null, unit: current.unit }
        emit(next)
        return next
      }
      return current
    }
    if (parsed.kind === 'number') {
      const target = parsed.unit
      const clamped = cleanNumber(parsed.amount, target.min, target.max, decimalPlaces(parsed.amount))
      const next: UnitValue = { amount: clamped, unit: target.value }
      emit(next)
      if (Number.isFinite(target.min) && parsed.amount < target.min) {
        wallRef.current = 'min'
        hitLimit('min', target)
      } else if (Number.isFinite(target.max) && parsed.amount > target.max) {
        wallRef.current = 'max'
        hitLimit('max', target)
      } else {
        clearLimit()
      }
      return next
    }
    const restored = isAuto ? 'auto' : formatDisplay(currentAmount as number, activeUnit.label)
    refuseText(`Invalid value, restored ${restored}`)
    return current
  }

  function endDrag() {
    if (dragRef.current?.rafId) {
      window.cancelAnimationFrame(dragRef.current.rafId)
      dragRef.current.rafId = 0
    }
    dragRef.current?.releaseSelection?.()
    escapeRef.current?.abort()
    escapeRef.current = null
    dragRef.current = null
    setScrubbing(false)
  }

  const clearLimitRef = useRef(clearLimit)
  clearLimitRef.current = clearLimit
  const hitLimitRef = useRef(hitLimit)
  hitLimitRef.current = hitLimit

  function flushDrag() {
    const drag = dragRef.current
    if (!drag) return
    drag.rafId = 0
    const steps = Math.trunc(drag.accum)
    if (!steps) return
    drag.accum -= steps
    const target = drag.unit
    const multiplier = drag.multiplier
    const places = Math.max(
      decimalPlaces(drag.amount),
      decimalPlaces(target.step) + (multiplier < 1 ? 1 : 0)
    )
    const rawNext = drag.amount + steps * target.step * multiplier
    const nextAmount = cleanNumber(rawNext, target.min, target.max, places)
    const hit: 'min' | 'max' | null =
      steps < 0 &&
      Number.isFinite(target.min) &&
      (rawNext < target.min || (drag.amount <= target.min && nextAmount === target.min))
        ? 'min'
        : steps > 0 &&
            Number.isFinite(target.max) &&
            (rawNext > target.max || (drag.amount >= target.max && nextAmount === target.max))
          ? 'max'
          : null
    if (nextAmount !== drag.amount || drag.fromAuto) {
      drag.amount = nextAmount
      drag.fromAuto = false
      emitRef.current({ amount: nextAmount, unit: target.value })
    } else {
      drag.accum = 0
    }
    if (hit) {
      if (drag.hitWall !== hit) {
        drag.hitWall = hit
        wallRef.current = hit
        hitLimitRef.current(hit, target)
      }
    } else if (nextAmount > target.min && nextAmount < target.max) {
      drag.hitWall = null
      clearLimitRef.current()
    }
  }

  const flushDragRef = useRef(flushDrag)
  flushDragRef.current = flushDrag

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = error
    if (!hadError && error && !disabled) respond(boxRef.current, 'refuse')
  }, [error, disabled])

  useEffect(() => {
    if (!disabled && !readOnly) return
    endDrag()
    setDraft(null)
    setMenuOpen(false)
    clearLimit()
  }, [disabled, readOnly])

  useEffect(() => {
    if (currentAmount !== null && currentAmount > activeUnit.min && currentAmount < activeUnit.max) {
      clearLimit()
    }
  }, [currentAmount, activeUnit.min, activeUnit.max])

  useEffect(
    () => () => {
      if (dragRef.current?.rafId) window.cancelAnimationFrame(dragRef.current.rafId)
      dragRef.current?.releaseSelection?.()
      escapeRef.current?.abort()
      window.clearTimeout(limitTimerRef.current)
    },
    []
  )

  function stepBy(direction: number, multiplier: number) {
    if (disabled || readOnly) return
    let target = activeUnit
    let base: number
    if (draft !== null) {
      const parsed = parseDraft(draft)
      if (parsed.kind === 'number') {
        target = parsed.unit
        base = cleanNumber(parsed.amount, target.min, target.max, decimalPlaces(parsed.amount))
      } else {
        base = currentAmount ?? clamp(0, target.min, target.max)
      }
    } else {
      base = currentAmount ?? clamp(0, target.min, target.max)
    }

    const places = Math.max(decimalPlaces(base), decimalPlaces(target.step) + (multiplier < 1 ? 1 : 0))
    const rawNext = base + direction * target.step * multiplier
    const nextAmount = cleanNumber(rawNext, target.min, target.max, places)
    setDraft(null)
    emit({ amount: nextAmount, unit: target.value })

    const hit: 'min' | 'max' | null =
      direction < 0 && Number.isFinite(target.min) && (rawNext < target.min || (base <= target.min && nextAmount === target.min))
        ? 'min'
        : direction > 0 && Number.isFinite(target.max) && (rawNext > target.max || (base >= target.max && nextAmount === target.max))
          ? 'max'
          : null

    if (hit) {
      if (wallRef.current !== hit) {
        wallRef.current = hit
        hitLimit(hit, target)
      }
    } else {
      clearLimit()
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (
      disabled ||
      readOnly ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return
    }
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
    if (
      event.key === 'Home' &&
      !event.shiftKey &&
      !event.altKey &&
      draft === null &&
      Number.isFinite(activeUnit.min)
    ) {
      event.preventDefault()
      emit({ amount: activeUnit.min, unit: activeUnit.value })
      if (currentAmount !== null && currentAmount <= activeUnit.min) {
        if (wallRef.current !== 'min') {
          wallRef.current = 'min'
          hitLimit('min')
        }
      } else {
        clearLimit()
      }
      return
    }
    if (
      event.key === 'End' &&
      !event.shiftKey &&
      !event.altKey &&
      draft === null &&
      Number.isFinite(activeUnit.max)
    ) {
      event.preventDefault()
      emit({ amount: activeUnit.max, unit: activeUnit.value })
      if (currentAmount !== null && currentAmount >= activeUnit.max) {
        if (wallRef.current !== 'max') {
          wallRef.current = 'max'
          hitLimit('max')
        }
      } else {
        clearLimit()
      }
    }
  }

  function handleUnitSelect(nextToken: string) {
    if (disabled || readOnly) return
    setDraft(null)
    clearLimit()
    if (allowAuto && nextToken === AUTO_TOKEN) {
      emit({ amount: null, unit: activeUnit.value })
      return
    }
    const target = options.find((u) => u.value === nextToken)
    if (!target) return
    const seed = currentAmount ?? lastAmountRef.current
    const clamped = cleanNumber(seed, target.min, target.max, decimalPlaces(seed))
    emit({ amount: clamped, unit: target.value })
    if (Number.isFinite(target.min) && seed < target.min) {
      wallRef.current = 'min'
      hitLimit('min', target)
    } else if (Number.isFinite(target.max) && seed > target.max) {
      wallRef.current = 'max'
      hitLimit('max', target)
    }
  }

  const canScrub = scrub && !disabled && !readOnly

  function handleLabelPointerDown(event: PointerEvent<HTMLLabelElement>) {
    if (!canScrub || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    const releaseSelection = holdSelection(event.currentTarget)
    const committed = commitDraft()
    const committedUnit = options.find((u) => u.value === committed.unit) ?? activeUnit
    const startAmount = committed.amount ?? clamp(0, committedUnit.min, committedUnit.max)
    let captured = false
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
      captured = true
    } catch {
      // Synthetic pointer events without an active pointer still track within the label.
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      accum: 0,
      amount: startAmount,
      fromAuto: committed.amount === null,
      unit: committedUnit,
      startValue: committed,
      moved: false,
      rtl: event.currentTarget.matches(':dir(rtl)'),
      captured,
      hitWall: null,
      multiplier: event.shiftKey ? 10 : event.altKey ? 0.1 : 1,
      rafId: 0,
      releaseSelection,
    }
    escapeRef.current?.abort()
    const controller = new AbortController()
    escapeRef.current = controller
    const labelEl = event.currentTarget
    window.addEventListener('blur', endDrag, { signal: controller.signal })
    window.addEventListener(
      'keydown',
      (keyEvent) => {
        if (keyEvent.key !== 'Escape' || !dragRef.current) return
        keyEvent.preventDefault()
        const { pointerId, startValue } = dragRef.current
        emitRef.current(startValue)
        clearLimitRef.current()
        endDrag()
        if (labelEl.hasPointerCapture(pointerId)) labelEl.releasePointerCapture(pointerId)
      },
      { capture: true, signal: controller.signal }
    )
  }

  function handleLabelPointerMove(event: PointerEvent<HTMLLabelElement>) {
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
    const nextMultiplier = event.shiftKey ? 10 : event.altKey ? 0.1 : 1
    if (nextMultiplier !== drag.multiplier && Math.trunc(drag.accum) !== 0) {
      if (drag.rafId) {
        window.cancelAnimationFrame(drag.rafId)
        drag.rafId = 0
      }
      flushDrag()
    }
    drag.multiplier = nextMultiplier
    const target = drag.unit
    if (drag.amount >= target.max && dx > 0 && drag.accum >= 0) {
      drag.accum = Math.min(drag.accum + dx / 2, 1)
    } else if (drag.amount <= target.min && dx < 0 && drag.accum <= 0) {
      drag.accum = Math.max(drag.accum + dx / 2, -1)
    } else {
      drag.accum += dx / 2
    }
    if (!drag.rafId && Math.trunc(drag.accum) !== 0) {
      drag.rafId = window.requestAnimationFrame(() => flushDragRef.current())
    }
  }

  function handleLabelPointerUp(event: PointerEvent<HTMLLabelElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    const moved = drag.moved
    if (drag.rafId) {
      window.cancelAnimationFrame(drag.rafId)
      drag.rafId = 0
    }
    if (moved) flushDrag()
    endDrag()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!moved) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }

  function handleLabelPointerCancel(event: PointerEvent<HTMLLabelElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    emit(drag.startValue)
    clearLimit()
    endDrag()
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

  const note = error || hint
  const noteId = note ? id + '-note' : undefined
  const showMenu = options.length > 1 || allowAuto
  const selectValue = isAuto ? AUTO_TOKEN : activeUnit.value
  const triggerLabel = isAuto ? 'auto' : activeUnit.label
  const [unitChangeState, setUnitChangeState] = useState({ label: triggerLabel, changed: false })
  if (unitChangeState.label !== triggerLabel) {
    setUnitChangeState({ label: triggerLabel, changed: true })
  }
  const displayValue = draft ?? (isAuto ? 'auto' : String(currentAmount))
  const hiddenValue = isAuto ? 'auto' : `${currentAmount}${activeUnit.value}`

  return (
    <div
      className={'iris ir-field ir-unit-field' + (className ? ' ' + className : '')}
      data-size={size}
      data-scrubbing={scrubbing || undefined}
      data-disabled={disabled || undefined}
    >
      <label
        htmlFor={id}
        className="ir-unit-field-label"
        data-scrub={canScrub || undefined}
        onPointerDown={handleLabelPointerDown}
        onPointerMove={handleLabelPointerMove}
        onPointerUp={handleLabelPointerUp}
        onPointerCancel={handleLabelPointerCancel}
        onLostPointerCapture={endDrag}
      >
        {label}
      </label>
      {name && <input type="hidden" name={name} disabled={disabled} value={hiddenValue} />}
      <div
        ref={boxRef}
        className="ir-unit-field-box"
        data-size={size}
        data-error={!!error || undefined}
        data-disabled={disabled || undefined}
        data-readonly={readOnly || undefined}
        data-scrubbing={scrubbing || undefined}
        data-open={menuOpen || undefined}
        data-limit={limit ?? undefined}
        onClick={(event) => {
          if (disabled) return
          if (event.target instanceof Element && event.target.closest('button, input')) return
          inputRef.current?.focus()
        }}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode={allowAuto ? 'text' : 'decimal'}
          role="spinbutton"
          className="ir-unit-field-input"
          data-auto={isAuto && draft === null ? 'true' : undefined}
          aria-valuenow={currentAmount ?? undefined}
          aria-valuemin={Number.isFinite(activeUnit.min) ? activeUnit.min : undefined}
          aria-valuemax={Number.isFinite(activeUnit.max) ? activeUnit.max : undefined}
          aria-valuetext={isAuto ? 'auto' : formatDisplay(currentAmount as number, activeUnit.label)}
          aria-invalid={!!error || undefined}
          aria-describedby={noteId}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete="off"
          spellCheck={false}
          value={displayValue}
          onChange={(event) => {
            if (disabled || readOnly) return
            setDraft(event.currentTarget.value)
          }}
          onFocus={handleFocus}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onBlur={() => {
            selectOnMouseUpRef.current = false
            commitDraft()
          }}
          onKeyDown={handleKeyDown}
        />
        {showMenu ? (
          <Base.Root
            value={selectValue}
            open={menuOpen}
            onOpenChange={(next) => {
              if (disabled || readOnly) return
              setMenuOpen(next)
            }}
            onValueChange={handleUnitSelect}
            disabled={disabled || readOnly}
          >
            <Base.Trigger
              {...pressFeedback}
              className="ir-unit-field-unit"
              aria-label={`${label} unit: ${triggerLabel}`}
              data-auto={isAuto || undefined}
            >
              <span className="ir-contact">
                <span
                  key={triggerLabel}
                  className={
                    unitChangeState.changed
                      ? 'ir-unit-field-unit-text ir-change'
                      : 'ir-unit-field-unit-text'
                  }
                >
                  {triggerLabel}
                </span>
                <ChevronDown size={size === 'small' ? 12 : 13} aria-hidden />
              </span>
            </Base.Trigger>
            <Base.Portal>
              <Base.Content
                className="iris ir-float ir-options ir-unit-field-menu"
                aria-label={`${label} unit`}
                position="popper"
                align="end"
                sideOffset={8}
                collisionPadding={16}
                onKeyDownCapture={(event) => {
                  event.currentTarget.dataset.interacting = ''
                }}
                onPointerDownCapture={(event) => {
                  event.currentTarget.dataset.interacting = ''
                }}
              >
                <Base.Viewport>
                  {options.map((unit) => (
                    <Base.Item
                      {...pressFeedback}
                      key={unit.value}
                      value={unit.value}
                      textValue={unit.label}
                      className="ir-option ir-unit-field-option"
                    >
                      <Base.ItemText>
                        <span className="ir-unit-field-option-label">{unit.label}</span>
                      </Base.ItemText>
                      <Base.ItemIndicator className="ir-mark">
                        <svg aria-hidden width="15" height="15" viewBox="0 0 16 16" fill="none">
                          <path
                            pathLength="1"
                            d="m3 8 3.5 3.5L13 5"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </Base.ItemIndicator>
                    </Base.Item>
                  ))}
                  {allowAuto && (
                    <>
                      <Base.Separator className="ir-menu-divider" />
                      <Base.Item
                        {...pressFeedback}
                        value={AUTO_TOKEN}
                        textValue="auto"
                        className="ir-option ir-unit-field-option"
                      >
                        <Base.ItemText>
                          <span className="ir-unit-field-option-label">auto</span>
                        </Base.ItemText>
                        <Base.ItemIndicator className="ir-mark">
                          <svg aria-hidden width="15" height="15" viewBox="0 0 16 16" fill="none">
                            <path
                              pathLength="1"
                              d="m3 8 3.5 3.5L13 5"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </Base.ItemIndicator>
                      </Base.Item>
                    </>
                  )}
                </Base.Viewport>
              </Base.Content>
            </Base.Portal>
          </Base.Root>
        ) : (
          <span className="ir-unit-field-static" aria-hidden>
            {activeUnit.label}
          </span>
        )}
      </div>
      {note && (
        <span
          id={noteId}
          className="ir-hint ir-unit-field-note"
          data-error={!!error || undefined}
          aria-live="polite"
        >
          {error && <CircleAlert size={14} aria-hidden />}
          <span>{note}</span>
        </span>
      )}
      <span className="ir-sr" role="status" aria-atomic="true">
        {notice}
      </span>
    </div>
  )
}
