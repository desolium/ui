import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react'
import CircleAlert from 'lucide-react/icons/circle-alert'
import Timer from 'lucide-react/icons/timer'
import { respond } from './respond'
import { clamp, useValue, type ControlSize, type ValueProps } from './shared'

export type DurationFormat = 'hh:mm:ss' | 'mm:ss' | 'mm:ss:ff' | 'hh:mm:ss:ff'

export interface DurationFieldProps extends ValueProps<number> {
  label: string
  format?: DurationFormat
  fps?: number
  min?: number
  max?: number
  size?: ControlSize
  hint?: string
  error?: string
  id?: string
  name?: string
  disabled?: boolean
  readOnly?: boolean
  className?: string
}

interface SegmentSpec {
  key: 'hours' | 'minutes' | 'seconds' | 'frames'
  label: string
  unitTicks: number
  max: number
  digits: number
}

function padDigits(value: number, digits: number) {
  return String(Math.max(0, Math.floor(value))).padStart(digits, '0')
}

function buildSpecs(format: DurationFormat, rate: number, maxTicks: number): SegmentSpec[] {
  const hasHours = format.startsWith('hh:')
  const hasFrames = format.endsWith(':ff')
  const frameDigits = Math.max(2, String(Math.max(0, rate - 1)).length)
  const specs: SegmentSpec[] = []

  if (hasHours) {
    const unitTicks = 3600 * rate
    const maxHours = Math.max(0, Math.floor(maxTicks / unitTicks))
    specs.push({
      key: 'hours',
      label: 'hours',
      unitTicks,
      max: maxHours,
      digits: Math.max(2, String(maxHours).length),
    })
  }

  const minuteTicks = 60 * rate
  const maxMinutes = hasHours ? 59 : Math.max(0, Math.floor(maxTicks / minuteTicks))
  specs.push({
    key: 'minutes',
    label: 'minutes',
    unitTicks: minuteTicks,
    max: maxMinutes,
    digits: hasHours ? 2 : Math.max(2, String(maxMinutes).length),
  })

  specs.push({
    key: 'seconds',
    label: 'seconds',
    unitTicks: rate,
    max: 59,
    digits: 2,
  })

  if (hasFrames) {
    specs.push({
      key: 'frames',
      label: 'frames',
      unitTicks: 1,
      max: Math.max(0, rate - 1),
      digits: frameDigits,
    })
  }

  return specs
}

function splitTicks(ticks: number, specs: readonly SegmentSpec[]): number[] {
  let remainder = Math.max(0, Math.floor(ticks))
  return specs.map((spec) => {
    const part = Math.floor(remainder / spec.unitTicks)
    remainder -= part * spec.unitTicks
    return part
  })
}

function combineParts(parts: readonly number[], specs: readonly SegmentSpec[]): number {
  let total = 0
  for (let i = 0; i < specs.length; i++) {
    total += parts[i] * specs[i].unitTicks
  }
  return total
}

function formatParts(parts: readonly number[], specs: readonly SegmentSpec[]): string {
  return parts.map((val, i) => padDigits(val, specs[i].digits)).join(':')
}

function parsePastedDuration(
  raw: string,
  specs: readonly SegmentSpec[],
  rate: number,
  hasFrames: boolean
): number | null {
  const text = raw.trim()
  if (!text) return null
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const seconds = Number(text)
    return Number.isFinite(seconds) ? Math.round(seconds * rate) : null
  }
  const tokens = text.split(/[:;.]/).map((t) => t.trim())
  if (tokens.length < 2 || tokens.length > 4 || tokens.some((t) => !/^\d+$/.test(t))) return null
  const nums = tokens.map(Number)

  if (nums.length === specs.length) {
    // Reject impossible non-leading parts like 75 seconds or frames >= rate.
    for (let i = 1; i < specs.length; i++) {
      if (nums[i] > specs[i].max) return null
    }
    return combineParts(nums, specs)
  }

  // Handle common shorthand such as pasting mm:ss into hh:mm:ss or mm:ss:ff, or hh:mm:ss:ff into mm:ss:ff.
  if (nums.length === 2) {
    const [m, s] = nums
    if (s > 59) return null
    return (m * 60 + s) * rate
  }
  if (nums.length === 3) {
    const [h, m, s] = nums
    if (m > 59 || s > 59) return null
    return (h * 3600 + m * 60 + s) * rate
  }
  if (nums.length === 4 && hasFrames) {
    const [h, m, s, f] = nums
    if (m > 59 || s > 59 || f >= rate) return null
    return (h * 3600 + m * 60 + s) * rate + f
  }
  return null
}

export function DurationField({
  label,
  format = 'hh:mm:ss',
  fps = 30,
  min = 0,
  max,
  size = 'medium',
  hint,
  error,
  id: givenId,
  name,
  disabled,
  readOnly,
  className = '',
  ...props
}: DurationFieldProps) {
  const fallbackId = useId()
  const baseId = givenId ?? fallbackId
  const labelId = baseId + '-label'

  const hasFrames = format.endsWith(':ff')
  const hasHours = format.startsWith('hh:')
  const rate = hasFrames ? clamp(Math.round(Number.isFinite(fps) ? fps : 30), 1, 240) : 1

  const defaultMaxSeconds = hasHours ? 99 * 3600 + 59 * 60 + 59 : 99 * 60 + 59
  const safeMin = Number.isFinite(min) ? Math.max(0, min) : 0
  const minTicks = Math.round(safeMin * rate)
  const rawMaxTicks =
    max !== undefined && Number.isFinite(max)
      ? Math.round(Math.max(0, max) * rate)
      : defaultMaxSeconds * rate + (hasFrames ? rate - 1 : 0)
  const maxTicks = Math.max(minTicks, rawMaxTicks)

  const specs = useMemo(() => buildSpecs(format, rate, maxTicks), [format, rate, maxTicks])

  const ticksToSeconds = (ticks: number) => {
    const bounded = clamp(Math.round(ticks), minTicks, maxTicks)
    return hasFrames ? Number((bounded / rate).toFixed(6)) : bounded
  }

  const [rawSeconds, setSeconds] = useValue(props, ticksToSeconds(minTicks))
  const safeSeconds = Number.isFinite(rawSeconds) ? rawSeconds : ticksToSeconds(minTicks)
  const currentTicks = clamp(Math.round(safeSeconds * rate), minTicks, maxTicks)
  const parts = useMemo(() => splitTicks(currentTicks, specs), [currentTicks, specs])
  const formatted = formatParts(parts, specs)

  const [draft, setDraft] = useState<{ index: number; text: string } | null>(null)
  const [limit, setLimit] = useState<'min' | 'max' | null>(null)
  const [status, setStatus] = useState('')

  const boxRef = useRef<HTMLDivElement>(null)
  const inputsRef = useRef<(HTMLInputElement | null)[]>([])
  const skipBlurRef = useRef(false)
  const composingRef = useRef(false)
  const wallRef = useRef<'min' | 'max' | number | null>(null)
  const repeatingRef = useRef(false)
  const timerRef = useRef(0)
  const selectRafRef = useRef(0)
  const prevErrorRef = useRef(error)

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = error
    if (!hadError && error && !disabled) respond(boxRef.current, 'refuse')
  }, [error, disabled])

  useEffect(() => {
    if (!disabled && !readOnly) return
    composingRef.current = false
    setDraft(null)
    clearFeedback()
  }, [disabled, readOnly])

  useEffect(() => {
    composingRef.current = false
    setDraft(null)
  }, [format, rate])

  useEffect(() => {
    if (currentTicks > minTicks && currentTicks < maxTicks) {
      clearFeedback()
    }
  }, [currentTicks, minTicks, maxTicks])

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current)
      window.cancelAnimationFrame(selectRafRef.current)
    },
    []
  )

  function scheduleSelect(input: HTMLInputElement | null) {
    if (!input) return
    window.cancelAnimationFrame(selectRafRef.current)
    selectRafRef.current = window.requestAnimationFrame(() => {
      selectRafRef.current = 0
      if (input.ownerDocument.activeElement === input) input.select()
    })
  }

  function clearFeedback() {
    window.clearTimeout(timerRef.current)
    timerRef.current = 0
    wallRef.current = null
    setLimit(null)
    setStatus('')
  }

  function scheduleClear() {
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      setLimit(null)
      setStatus('')
    }, 1400)
  }

  function hitBound(side: 'min' | 'max') {
    if (wallRef.current === side) return
    const direction = (side === 'max' ? 1 : -1) as 1 | -1
    respond(boxRef.current, 'edgeX', direction)
    wallRef.current = side
    setLimit(side)
    const boundText = formatParts(splitTicks(side === 'min' ? minTicks : maxTicks, specs), specs)
    setStatus(side === 'min' ? `Minimum ${boundText} reached` : `Maximum ${boundText} reached`)
    scheduleClear()
  }

  function refuseSegment(index: number, reason?: string) {
    if (repeatingRef.current && wallRef.current === index) return
    const spec = specs[index]
    const message =
      reason ??
      `${spec.label[0].toUpperCase()}${spec.label.slice(1)} must be ${padDigits(0, spec.digits)} to ${padDigits(spec.max, spec.digits)}`
    respond(boxRef.current, 'refuse')
    wallRef.current = index
    setLimit(null)
    setStatus(message)
    scheduleClear()
  }

  function commitTicks(rawTicks: number) {
    const bounded = clamp(Math.round(rawTicks), minTicks, maxTicks)
    setSeconds(ticksToSeconds(bounded))
    setDraft(null)
    if (rawTicks < minTicks) {
      hitBound('min')
    } else if (rawTicks > maxTicks) {
      hitBound('max')
    } else {
      clearFeedback()
    }
  }

  function commitSegmentValue(index: number, nextPart: number) {
    const nextParts = [...parts]
    nextParts[index] = nextPart
    const total = combineParts(nextParts, specs)
    commitTicks(total)
  }

  function focusSegment(index: number) {
    const target = inputsRef.current[index]
    if (!target) return
    target.focus()
    target.select()
  }

  function jumpSegment(from: number, to: number, shouldCommit: boolean, popCompleted = false) {
    if (shouldCommit && draft?.index === from && /^\d+$/.test(draft.text)) {
      commitSegmentValue(from, Number(draft.text))
      if (popCompleted) respond(inputsRef.current[from], 'pop')
    } else {
      setDraft(null)
    }
    skipBlurRef.current = true
    focusSegment(to)
  }

  function handleSegmentChange(index: number, next: string, fromComposition = false) {
    if (disabled || readOnly) return
    if (composingRef.current && !fromComposition) {
      setDraft({ index, text: next })
      return
    }
    const spec = specs[index]
    const valid = /^\d*$/.test(next) && next.length <= spec.digits && (next === '' || Number(next) <= spec.max)
    if (!valid) {
      if (fromComposition) setDraft(null)
      refuseSegment(index)
      if (fromComposition || draft?.index !== index) {
        scheduleSelect(inputsRef.current[index])
      }
      return
    }
    clearFeedback()
    if (next === '') {
      setDraft({ index, text: '' })
      return
    }
    const numeric = Number(next)
    const complete = next.length === spec.digits || numeric * 10 > spec.max
    if (complete) {
      commitSegmentValue(index, numeric)
      if (index < specs.length - 1) {
        respond(inputsRef.current[index], 'pop')
        queueMicrotask(() => focusSegment(index + 1))
      } else {
        respond(boxRef.current, 'glow')
      }
    } else {
      setDraft({ index, text: next })
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    if (disabled || readOnly) return
    const text = event.clipboardData.getData('text')
    const parsedTicks = parsePastedDuration(text, specs, rate, hasFrames)
    event.preventDefault()
    if (parsedTicks === null) {
      respond(boxRef.current, 'refuse')
      setStatus(`Invalid duration, expected ${format}`)
      scheduleClear()
      return
    }
    commitTicks(parsedTicks)
    if (parsedTicks >= minTicks && parsedTicks <= maxTicks) {
      respond(boxRef.current, 'glow')
      setStatus(`Set duration to ${formatParts(splitTicks(parsedTicks, specs), specs)}`)
      scheduleClear()
    }
    scheduleSelect(inputsRef.current[index])
  }

  function handleSegmentKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (
      disabled ||
      readOnly ||
      composingRef.current ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return
    }
    repeatingRef.current = event.repeat
    const spec = specs[index]
    const input = event.currentTarget
    const isEditing = draft?.index === index
    const hasDigits = isEditing && /^\d+$/.test(draft.text)

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      const baseTicks = hasDigits
        ? combineParts(
            parts.map((p, idx) => (idx === index ? Number(draft.text) : p)),
            specs
          )
        : currentTicks
      const direction = event.key === 'ArrowUp' || event.key === 'PageUp' ? 1 : -1
      const multiplier = event.key === 'PageUp' || event.key === 'PageDown' || event.shiftKey ? 10 : 1
      const rawNext = baseTicks + direction * spec.unitTicks * multiplier
      const hit: 'min' | 'max' | null =
        direction < 0 && (rawNext < minTicks || baseTicks <= minTicks)
          ? 'min'
          : direction > 0 && (rawNext > maxTicks || baseTicks >= maxTicks)
            ? 'max'
            : null
      setSeconds(ticksToSeconds(rawNext))
      setDraft(null)
      if (hit) hitBound(hit)
      else clearFeedback()
      scheduleSelect(input)
      return
    }

    if (event.key === 'Home') {
      event.preventDefault()
      setDraft(null)
      setSeconds(ticksToSeconds(minTicks))
      if (currentTicks <= minTicks) hitBound('min')
      else clearFeedback()
      scheduleSelect(input)
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      setDraft(null)
      setSeconds(ticksToSeconds(maxTicks))
      if (currentTicks >= maxTicks) hitBound('max')
      else clearFeedback()
      scheduleSelect(input)
      return
    }

    if (event.key === 'ArrowRight' && index < specs.length - 1) {
      event.preventDefault()
      jumpSegment(index, index + 1, true)
      return
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      jumpSegment(index, index - 1, true)
      return
    }

    if ((event.key === ':' || event.key === ';' || event.key === '.') && index < specs.length - 1) {
      event.preventDefault()
      jumpSegment(index, index + 1, true, true)
      return
    }

    if (event.key === 'Backspace' && index > 0 && isEditing && draft.text === '') {
      event.preventDefault()
      jumpSegment(index, index - 1, false)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      if (hasDigits) {
        commitSegmentValue(index, Number(draft.text))
        if (index < specs.length - 1) respond(inputsRef.current[index], 'pop')
        else respond(boxRef.current, 'glow')
      } else {
        setDraft(null)
      }
      scheduleSelect(input)
      return
    }

    if (event.key === 'Escape' && isEditing) {
      event.preventDefault()
      event.stopPropagation()
      clearFeedback()
      setDraft(null)
      scheduleSelect(input)
    }
  }

  const note = error || hint
  const noteId = note ? baseId + '-note' : undefined
  const badgeText = hasFrames ? `${rate} fps` : format

  return (
    <div
      className={'iris ir-field ir-duration-field' + (className ? ' ' + className : '')}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={noteId}
      data-size={size}
      data-disabled={disabled || undefined}
    >
      <label id={labelId} htmlFor={baseId + '-seg-0'} className="ir-duration-field-label">
        {label}
      </label>
      {name && <input type="hidden" name={name} disabled={disabled} value={String(ticksToSeconds(currentTicks))} />}
      <div
        ref={boxRef}
        className="ir-duration-field-box"
        data-size={size}
        data-segments={specs.length}
        data-error={!!error || undefined}
        data-disabled={disabled || undefined}
        data-readonly={readOnly || undefined}
        data-limit={limit ?? undefined}
        onClick={(event) => {
          if (disabled) return
          if (event.target instanceof Element && event.target.closest('input')) return
          if (event.target instanceof Element && event.target.closest('.ir-duration-field-format')) {
            focusSegment(specs.length - 1)
            return
          }
          focusSegment(0)
        }}
      >
        <Timer size={size === 'small' ? 15 : 16} className="ir-duration-field-icon" aria-hidden />
        <div className="ir-duration-field-segments" dir="ltr">
          {specs.map((spec, index) => {
            const isEditing = draft?.index === index
            const text = isEditing ? draft.text : padDigits(parts[index], spec.digits)
            const numeric =
              isEditing && /^\d+$/.test(draft.text) ? Number(draft.text) : parts[index]
            return (
              <Fragment key={spec.key}>
                {index > 0 && (
                  <span className="ir-duration-field-sep" aria-hidden>
                    :
                  </span>
                )}
                <input
                  id={baseId + '-seg-' + index}
                  ref={(node) => {
                    inputsRef.current[index] = node
                  }}
                  type="text"
                  inputMode="numeric"
                  role="spinbutton"
                  className="ir-duration-field-segment"
                  style={{ width: `${spec.digits + 1.4}ch` }}
                  aria-label={`${label} ${spec.label}`}
                  aria-valuenow={numeric}
                  aria-valuetext={padDigits(numeric, spec.digits) + ' ' + spec.label}
                  aria-valuemin={0}
                  aria-valuemax={spec.max}
                  aria-invalid={!!error || undefined}
                  aria-describedby={noteId}
                  disabled={disabled}
                  readOnly={readOnly}
                  autoComplete="off"
                  spellCheck={false}
                  value={text}
                  onFocus={(event) => event.currentTarget.select()}
                  onClick={(event) => event.currentTarget.select()}
                  onCompositionStart={() => {
                    composingRef.current = true
                  }}
                  onCompositionEnd={(event) => {
                    composingRef.current = false
                    handleSegmentChange(index, event.currentTarget.value, true)
                  }}
                  onChange={(event) => handleSegmentChange(index, event.currentTarget.value)}
                  onPaste={(event) => handlePaste(index, event)}
                  onKeyDown={(event) => handleSegmentKeyDown(index, event)}
                  onKeyUp={() => {
                    repeatingRef.current = false
                  }}
                  onBlur={() => {
                    repeatingRef.current = false
                    composingRef.current = false
                    if (skipBlurRef.current) {
                      skipBlurRef.current = false
                      return
                    }
                    if (draft?.index === index) {
                      if (/^\d+$/.test(draft.text)) commitSegmentValue(index, Number(draft.text))
                      else setDraft(null)
                    }
                  }}
                />
              </Fragment>
            )
          })}
        </div>
        <span className="ir-duration-field-format" aria-hidden title={formatted}>
          {badgeText}
        </span>
      </div>
      {note && (
        <span
          id={noteId}
          className="ir-hint ir-duration-field-note"
          data-error={!!error || undefined}
          aria-live="polite"
        >
          {error && <CircleAlert size={14} aria-hidden />}
          <span>{note}</span>
        </span>
      )}
      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
    </div>
  )
}
