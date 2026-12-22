import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import * as Range from 'radix-ui/slider'
import ChevronUp from 'lucide-react/icons/chevron-up'
import ChevronDown from 'lucide-react/icons/chevron-down'
import Eye from 'lucide-react/icons/eye'
import EyeOff from 'lucide-react/icons/eye-off'
import ArrowLeftRight from 'lucide-react/icons/arrow-left-right'
import { ActionKey, clamp, holdSelection, Readout, useValue, type ValueProps } from './shared'
import { respond } from './respond'
import type { SliderProps } from './controls'

export type Point = [number, number]
const round = (v: number) => Math.round(v * 100) / 100
const pct = (value: number) => value * 100 + '%'

function decimalPlaces(n: number) {
  const [base, exponent = '0'] = String(n).split('e')
  return (base.split('.')[1]?.length ?? 0) - Number(exponent)
}

function snapValue(value: number, min: number, max: number, step: number) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 0
  if (max <= min || !Number.isFinite(value)) return Object.is(min, -0) ? 0 : min
  const clamped = clamp(value, min, max)
  const index = (clamped - min) / step
  if (Number.isInteger(index)) return Object.is(clamped, -0) ? 0 : clamped
  const precision = Math.min(100, Math.max(0, decimalPlaces(min), decimalPlaces(step)))
  const at = (n: number) => {
    const rounded = Number((min + n * step).toFixed(precision))
    return Object.is(rounded, -0) ? 0 : rounded
  }
  const tolerance = Number.EPSILON * Math.max(Math.abs(clamped), Math.abs(min), step)
  const nearest = Math.round((clamped - min + tolerance) / step)
  const snapped = at(nearest)
  return snapped > max ? at(nearest - 1) : snapped
}

const DIAL_TICKS = Array.from({ length: 41 }, (_, i) => ({
  i,
  rotate: 'rotate(' + (-140 + 7 * i) + ' 60 60)',
  y2: i % 5 === 0 ? 15 : 10,
}))

function pointInRect(rect: DOMRect, clientX: number, clientY: number): Point {
  const x = rect.width > 0 ? clamp((clientX - rect.left) / rect.width) : 0
  const y = rect.height > 0 ? clamp((clientY - rect.top) / rect.height) : 0
  return [x, y]
}

// Native pointer capture keeps fast drags continuous outside the surface; cache the rect on
// pointerdown and coalesce moves to one animation frame so layout is never read mid-drag.
function useSurfaceDrag(
  change: (point: Point, start: boolean, event: ReactPointerEvent<HTMLElement> | null) => void,
  disabled?: boolean
) {
  const changeRef = useRef(change)
  changeRef.current = change
  const stateRef = useRef<{
    pointerId: number
    target: HTMLElement
    rect: DOMRect
    pending: Point | null
    raf: number
  } | null>(null)

  const stop = useCallback((flush: boolean) => {
    const active = stateRef.current
    if (!active) return
    if (active.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
    const pending = flush ? active.pending : null
    active.pending = null
    delete active.target.dataset.dragging
    stateRef.current = null
    if (pending) changeRef.current(pending, false, null)
  }, [])

  useEffect(() => {
    if (!disabled) return
    const active = stateRef.current
    stop(false)
    if (active && active.target.hasPointerCapture(active.pointerId)) {
      try {
        active.target.releasePointerCapture(active.pointerId)
      } catch {
        // Already released.
      }
    }
  }, [disabled, stop])

  useEffect(() => () => stop(false), [stop])

  return {
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (disabled || e.button !== 0 || !e.isPrimary) return
      const target = e.currentTarget
      try {
        target.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic pointer events cannot be captured.
      }
      holdSelection(target)
      target.dataset.dragging = 'true'
      const rect = target.getBoundingClientRect()
      stateRef.current = {
        pointerId: e.pointerId,
        target,
        rect,
        pending: null,
        raf: 0,
      }
      changeRef.current(pointInRect(rect, e.clientX, e.clientY), true, e)
    },
    onPointerMove(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (disabled || !e.isPrimary || !active || active.pointerId !== e.pointerId) return
      active.pending = pointInRect(active.rect, e.clientX, e.clientY)
      if (!active.raf) {
        active.raf = requestAnimationFrame(() => {
          const current = stateRef.current
          if (!current) return
          current.raf = 0
          const pt = current.pending
          current.pending = null
          if (pt) changeRef.current(pt, false, null)
        })
      }
    },
    onPointerUp(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (!active || active.pointerId !== e.pointerId) return
      stop(true)
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    },
    onPointerCancel(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (!active || active.pointerId !== e.pointerId) return
      stop(false)
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    },
    onLostPointerCapture(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (!active || active.pointerId !== e.pointerId) return
      stop(false)
    },
  }
}

export type DialProps = SliderProps
export function Dial({
  label,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  name,
  unit = '',
  ...props
}: DialProps) {
  const rawMin = Number.isFinite(min) ? min : 0
  const rawMax = Number.isFinite(max) ? max : 100
  const lo = Math.min(rawMin, rawMax)
  const hi = Math.max(rawMin, rawMax)
  const [raw, set] = useValue(props, lo)
  const increment = step > 0 && Number.isFinite(step) ? step : 1
  const high = snapValue(hi, lo, hi, increment)
  const span = hi - lo
  const blocked = Boolean(disabled || high <= lo)
  const value = snapValue(raw, lo, hi, increment)
  const t = span > 0 ? clamp((value - lo) / span) : 0
  const ratioRef = useRef(t)
  ratioRef.current = t
  const latestRef = useRef(value)
  latestRef.current = value
  const faceRef = useRef<HTMLDivElement>(null)
  const valueRef = useRef<HTMLSpanElement>(null)
  const announcedRef = useRef<-1 | 0 | 1>(0)
  const [notice, setNotice] = useState('')

  function answerEnd(direction: -1 | 1) {
    if (high <= lo || announcedRef.current === direction) return
    announcedRef.current = direction
    respond(valueRef.current, 'edgeX', direction)
    respond(faceRef.current, 'glow')
    setNotice((direction < 0 ? 'Minimum ' + lo : 'Maximum ' + high) + unit + ' reached')
  }

  function commitDial(next: number) {
    const cur = latestRef.current
    if (cur > lo && cur < high) announcedRef.current = 0
    latestRef.current = next
    if (next !== cur) set(next)
    if (high <= lo) return
    if (next <= lo) {
      answerEnd(-1)
    } else if (next >= high) {
      answerEnd(1)
    } else {
      announcedRef.current = 0
      if (notice) setNotice('')
    }
  }

  function point([x, y]: Point, start: boolean) {
    if (blocked || span <= 0 || Math.hypot(x - 0.5, y - 0.5) < 0.06) return
    const angle = (Math.atan2(x - 0.5, 0.5 - y) * 180) / Math.PI
    // Hold the nearest endpoint when dragging across the 6-o'clock gap so the dial never jumps end-to-end.
    let ratio: number
    if (Math.abs(angle) > 140) {
      ratio = start ? (angle >= 0 ? 1 : 0) : ratioRef.current >= 0.5 ? 1 : 0
    } else {
      ratio = clamp((angle + 140) / 280)
    }
    ratioRef.current = ratio
    commitDial(snapValue(lo + ratio * span, lo, hi, increment))
  }

  const faceDrag = useSurfaceDrag(point, blocked)
  const litThreshold = t * 40

  return (
    <div className="iris ir-dial" data-disabled={blocked || undefined}>
      <div ref={faceRef} className="ir-dial-face" {...faceDrag}>
        <svg viewBox="0 0 120 120" aria-hidden>
          {DIAL_TICKS.map((tick) => (
            <line
              key={tick.i}
              transform={tick.rotate}
              x1={60}
              y1={5}
              x2={60}
              y2={tick.y2}
              stroke={tick.i <= litThreshold ? 'var(--iris-text)' : 'var(--iris-rim)'}
              strokeLinecap="round"
            />
          ))}
          <circle cx="60" cy="60" r="39" fill="var(--iris-raised)" stroke="var(--iris-rim)" />
          <circle
            cx="60"
            cy="29"
            r="3"
            fill="var(--iris-text)"
            transform={'rotate(' + (-140 + 280 * t) + ' 60 60)'}
          />
        </svg>
        <span
          ref={valueRef}
          className="ir-value"
          data-limit={high > lo && (value <= lo || value >= high) ? 'true' : undefined}
        >
          {value}
          {unit}
        </span>
        <input
          type="range"
          className="ir-hidden-range"
          aria-label={label}
          name={name}
          min={lo}
          max={hi}
          step={increment}
          value={value}
          disabled={blocked}
          aria-valuetext={value + unit}
          onKeyDown={(e) => {
            if (blocked || e.repeat) return
            if (value > lo && value < high) announcedRef.current = 0
            if (value <= lo && (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown')) {
              answerEnd(-1)
            } else if (
              value >= high &&
              (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp')
            ) {
              answerEnd(1)
            }
          }}
          onChange={(e) => {
            if (!Number.isNaN(e.target.valueAsNumber)) commitDial(snapValue(e.target.valueAsNumber, lo, hi, increment))
          }}
        />
      </div>
      <span className="ir-muted ir-dial-label">{label}</span>
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}

export interface XYPadProps extends ValueProps<Point> {
  label: string
  disabled?: boolean
}
function describeWall(wx: -1 | 0 | 1, wy: -1 | 0 | 1) {
  const vertical = wy < 0 ? 'top' : wy > 0 ? 'bottom' : ''
  const horizontal = wx < 0 ? 'left' : wx > 0 ? 'right' : ''
  if (vertical && horizontal) return `Reached ${vertical} ${horizontal} corner`
  if (vertical) return `Reached ${vertical} edge`
  if (horizontal) return `Reached ${horizontal} edge`
  return ''
}
export function XYPad({ label, disabled, ...props }: XYPadProps) {
  const [value, set] = useValue<Point>(props, [0.5, 0.5])
  const x = round(clamp(Number.isFinite(value?.[0]) ? value[0] : 0.5))
  const y = round(clamp(Number.isFinite(value?.[1]) ? value[1] : 0.5))
  const latestRef = useRef<Point>([x, y])
  latestRef.current = [x, y]
  const padRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const wallRef = useRef<{ x: -1 | 0 | 1; y: -1 | 0 | 1 }>({ x: 0, y: 0 })
  const [notice, setNotice] = useState('')

  function answerWall(wx: -1 | 0 | 1, wy: -1 | 0 | 1, hitX: boolean, hitY: boolean) {
    // Keep the pad box stationary so the marker tracks the pointer 1:1; glow the surface and nudge the readout.
    respond(padRef.current, 'glow')
    if (hitX && wx !== 0) respond(readoutRef.current, 'edgeX', wx)
    else if (hitY && wy !== 0) respond(readoutRef.current, 'edgeY', wy)
    setNotice(describeWall(wx, wy))
  }

  function commit(next: Point) {
    const [cx, cy] = latestRef.current
    if (cx > 0 && cx < 1) wallRef.current.x = 0
    if (cy > 0 && cy < 1) wallRef.current.y = 0
    const changed = next[0] !== cx || next[1] !== cy
    latestRef.current = next
    if (changed) set(next)
    const wx: -1 | 0 | 1 = next[0] <= 0 ? -1 : next[0] >= 1 ? 1 : 0
    const wy: -1 | 0 | 1 = next[1] >= 1 ? -1 : next[1] <= 0 ? 1 : 0
    const hitX = wx !== 0 && wx !== wallRef.current.x
    const hitY = wy !== 0 && wy !== wallRef.current.y
    wallRef.current = { x: wx, y: wy }
    if (hitX || hitY) answerWall(wx, wy, hitX, hitY)
    else if (wx === 0 && wy === 0 && notice) setNotice('')
  }

  const padDrag = useSurfaceDrag(([a, b]) => {
    if (!disabled) commit([round(a), round(1 - b)])
  }, disabled)

  return (
    <div
      className="iris ir-stack ir-studio-stack"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <div className="ir-row">
        <span>{label}</span>
        <span
          ref={readoutRef}
          className="ir-value"
          data-limit={x <= 0 || x >= 1 || y <= 0 || y >= 1 ? 'true' : undefined}
        >
          X {x.toFixed(2)} · Y {y.toFixed(2)}
        </span>
      </div>
      <div
        ref={padRef}
        className="ir-pad"
        style={{ '--x': x, '--y': y } as CSSProperties}
        data-wall-x={x <= 0 ? 'min' : x >= 1 ? 'max' : undefined}
        data-wall-y={y <= 0 ? 'min' : y >= 1 ? 'max' : undefined}
        {...padDrag}
      >
        <i aria-hidden />
        <i aria-hidden />
        <b aria-hidden />
        {(['X', 'Y'] as const).map((axis, i) => (
          <input
            key={axis}
            type="range"
            className="ir-hidden-range"
            min={0}
            max={1}
            step={0.01}
            aria-label={label + ' ' + axis}
            aria-valuetext={(i ? y : x).toFixed(2)}
            value={i ? y : x}
            disabled={disabled}
            onKeyDown={(e) => {
              if (disabled || e.repeat) return
              if (x > 0 && x < 1) wallRef.current.x = 0
              if (y > 0 && y < 1) wallRef.current.y = 0
              const dec = e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown'
              const inc = e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp'
              if (!i) {
                if (dec && x <= 0 && wallRef.current.x !== -1) {
                  wallRef.current.x = -1
                  answerWall(-1, wallRef.current.y, true, false)
                } else if (inc && x >= 1 && wallRef.current.x !== 1) {
                  wallRef.current.x = 1
                  answerWall(1, wallRef.current.y, true, false)
                }
              } else {
                if (dec && y <= 0 && wallRef.current.y !== 1) {
                  wallRef.current.y = 1
                  answerWall(wallRef.current.x, 1, false, true)
                } else if (inc && y >= 1 && wallRef.current.y !== -1) {
                  wallRef.current.y = -1
                  answerWall(wallRef.current.x, -1, false, true)
                }
              }
            }}
            onChange={(e) => {
              const n = e.target.valueAsNumber
              if (Number.isNaN(n)) return
              const [cx, cy] = latestRef.current
              commit(i ? [cx, round(clamp(n))] : [round(clamp(n)), cy])
            }}
          />
        ))}
      </div>
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}

export interface RangeSliderProps extends ValueProps<Point> {
  label: string
  min?: number
  max?: number
  step?: number
  unit?: string
  disabled?: boolean
  name?: string
}
export function RangeSlider({
  label,
  min = 0,
  max = 100,
  step = 1,
  unit = '',
  disabled,
  name,
  ...props
}: RangeSliderProps) {
  const rawMin = Number.isFinite(min) ? min : 0
  const rawMax = Number.isFinite(max) ? max : 100
  const lo = Math.min(rawMin, rawMax)
  const hi = Math.max(rawMin, rawMax)
  const increment = step > 0 && Number.isFinite(step) ? step : 1
  const highBound = snapValue(hi, lo, hi, increment)
  const blocked = Boolean(disabled || highBound <= lo)
  const [value, set] = useValue<Point>(props, [lo, highBound])
  const v0 = Number.isFinite(value?.[0]) ? value[0] : lo
  const v1 = Number.isFinite(value?.[1]) ? value[1] : highBound
  const low = snapValue(Math.min(v0, v1), lo, hi, increment)
  const high = snapValue(Math.max(v0, v1), lo, hi, increment)
  const trackRef = useRef<HTMLSpanElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const latestRef = useRef<Point>([low, high])
  latestRef.current = [low, high]
  const limitsRef = useRef({ min: false, max: false, met: false })
  const [notice, setNotice] = useState('')

  function answerEnd(direction: -1 | 1) {
    respond(trackRef.current, 'edgeX', direction)
    respond(readoutRef.current, 'pop')
    setNotice((direction < 0 ? 'Minimum ' + lo : 'Maximum ' + highBound) + unit + ' reached')
  }

  function answerMet(at: number) {
    respond(trackRef.current, 'glow')
    respond(readoutRef.current, 'pop')
    setNotice('Range grips met at ' + at + unit)
  }

  function handleThumbKeyDown(which: 'min' | 'max', e: ReactKeyboardEvent<HTMLSpanElement>) {
    if (blocked || e.repeat) return
    if (low > lo) limitsRef.current.min = false
    if (high < highBound) limitsRef.current.max = false
    if (low !== high) limitsRef.current.met = false
    const rtl = e.currentTarget.matches(':dir(rtl)')
    const dec = (rtl ? e.key === 'ArrowRight' : e.key === 'ArrowLeft') || e.key === 'ArrowDown' || e.key === 'PageDown'
    const inc = (rtl ? e.key === 'ArrowLeft' : e.key === 'ArrowRight') || e.key === 'ArrowUp' || e.key === 'PageUp'
    if (which === 'min') {
      if (dec && low <= lo && !limitsRef.current.min) {
        limitsRef.current.min = true
        answerEnd(-1)
      } else if (inc && low === high && !limitsRef.current.met) {
        limitsRef.current.met = true
        answerMet(low)
      }
    } else {
      if (inc && high >= highBound && !limitsRef.current.max) {
        limitsRef.current.max = true
        answerEnd(1)
      } else if (dec && low === high && !limitsRef.current.met) {
        limitsRef.current.met = true
        answerMet(high)
      }
    }
  }

  return (
    <div
      className="iris ir-stack ir-studio-stack"
      role="group"
      aria-label={label}
      data-disabled={blocked || undefined}
    >
      <div className="ir-row">
        <span>{label}</span>
        <span
          ref={readoutRef}
          className="ir-value"
          data-limit={highBound > lo && (low <= lo || high >= highBound || low === high) ? 'true' : undefined}
        >
          {low}
          {unit} – {high}
          {unit}
        </span>
      </div>
      <Range.Root
        className="ir-dual"
        min={lo}
        max={highBound > lo ? hi : lo + increment}
        step={increment}
        disabled={blocked}
        name={name}
        value={[low, high]}
        onPointerDown={(e) => {
          if (!blocked && e.button === 0 && e.isPrimary) holdSelection(e.currentTarget)
        }}
        onValueChange={(v) => {
          if (blocked) return
          const nextLow = snapValue(v[0] ?? low, lo, hi, increment)
          const nextHigh = snapValue(v[1] ?? high, lo, hi, increment)
          const [prevLow, prevHigh] = latestRef.current
          latestRef.current = [nextLow, nextHigh]
          if (prevLow > lo) limitsRef.current.min = false
          if (prevHigh < highBound) limitsRef.current.max = false
          if (prevLow !== prevHigh) limitsRef.current.met = false
          if (nextLow !== prevLow || nextHigh !== prevHigh) set([nextLow, nextHigh])
          const hitMin = nextLow <= lo && !limitsRef.current.min
          const hitMax = nextHigh >= highBound && !limitsRef.current.max
          const crossed =
            (prevLow < prevHigh && nextLow >= prevHigh) ||
            (prevHigh > prevLow && nextHigh <= prevLow)
          const hitMet = (nextLow === nextHigh || crossed) && !limitsRef.current.met
          limitsRef.current = {
            min: nextLow <= lo,
            max: nextHigh >= highBound,
            met: nextLow === nextHigh,
          }
          if (hitMet) {
            const meetPoint =
              nextLow === nextHigh ? nextLow : nextLow >= prevHigh ? prevHigh : prevLow
            answerMet(meetPoint)
          } else if (hitMin) answerEnd(-1)
          else if (hitMax) answerEnd(1)
          else if (!limitsRef.current.min && !limitsRef.current.max && !limitsRef.current.met && notice) {
            setNotice('')
          }
        }}
      >
        <Range.Track ref={trackRef} className="ir-dual-track">
          <Range.Range />
        </Range.Track>
        <Range.Thumb
          className="ir-grip"
          aria-label={label + ' minimum'}
          aria-valuetext={low + unit}
          onKeyDown={(e) => handleThumbKeyDown('min', e)}
        />
        <Range.Thumb
          className="ir-grip"
          aria-label={label + ' maximum'}
          aria-valuetext={high + unit}
          onKeyDown={(e) => handleThumbKeyDown('max', e)}
        />
      </Range.Root>
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}

export interface WaveformProps extends ValueProps<number> {
  label: string
  samples: readonly number[]
  duration: number
  disabled?: boolean
}
function time(seconds: number) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0')
}
const WaveformBars = memo(function WaveformBars({
  peaks,
  litCount,
}: {
  peaks: readonly number[]
  litCount: number
}) {
  if (peaks.length === 0) return <span className="ir-wave-empty" aria-hidden />
  return (
    <>
      {peaks.map((h, i) => (
        <i key={i} aria-hidden data-lit={i < litCount} style={{ height: pct(h) }} />
      ))}
    </>
  )
})

export function Waveform({ label, samples, duration, disabled, ...props }: WaveformProps) {
  const [raw, set] = useValue(props, 0)
  const end = Number.isFinite(duration) ? Math.max(0, duration) : 0
  const value = clamp(Number.isFinite(raw) ? raw : 0, 0, end)
  const progress = end > 0 ? value / end : 0
  const blocked = Boolean(disabled || !end)
  const step = end >= 10 ? 1 : 0.1
  const peaks = useMemo(() => {
    const size = Math.min(100, samples.length)
    return Array.from({ length: size }, (_, i) => {
      let peak = 0
      for (
        let j = Math.floor((i * samples.length) / size);
        j < Math.floor(((i + 1) * samples.length) / size);
        j++
      ) {
        const sample = samples[j]
        if (Number.isFinite(sample)) peak = Math.max(peak, Math.abs(sample))
      }
      return clamp(peak, 0.05, 1)
    })
  }, [samples])
  const litCount = peaks.length > 0 ? Math.floor(progress * peaks.length + 0.5) : 0
  const waveDrag = useSurfaceDrag(([x]) => {
    if (!blocked) set(round(x * end))
  }, blocked)

  return (
    <div className="iris ir-stack ir-studio-stack" data-disabled={blocked || undefined}>
      <Readout label={label}>
        {time(value)} / {time(end)}
      </Readout>
      <div
        className="ir-wave"
        style={{ '--progress': progress } as CSSProperties}
        {...waveDrag}
      >
        <WaveformBars peaks={peaks} litCount={litCount} />
        <b aria-hidden />
        <input
          type="range"
          className="ir-hidden-range"
          aria-label={label}
          disabled={blocked}
          min={0}
          max={end}
          step={step}
          value={value}
          aria-valuetext={`${time(value)} of ${time(end)}`}
          onChange={(e) => {
            if (!Number.isNaN(e.target.valueAsNumber)) set(clamp(e.target.valueAsNumber, 0, end))
          }}
        />
      </div>
    </div>
  )
}

export interface ComparisonProps extends ValueProps<number> {
  label: string
  before: ReactNode
  after: ReactNode
  disabled?: boolean
}
export function Comparison({ label, before, after, disabled, ...props }: ComparisonProps) {
  const [value, set] = useValue(props, 50)
  const pos = Math.round(clamp(Number.isFinite(value) ? value : 50, 0, 100))
  const compareDrag = useSurfaceDrag(([x]) => {
    if (!disabled) set(Math.round(x * 100))
  }, disabled)

  return (
    <div
      className="iris ir-comparison"
      data-disabled={disabled || undefined}
      {...compareDrag}
    >
      <div>{after}</div>
      <div style={{ clipPath: 'inset(0 ' + (100 - pos) + '% 0 0)' }}>{before}</div>
      <span
        className="ir-comparison-overlay"
        aria-hidden
        style={{ '--pos': pos } as CSSProperties}
      >
        <i />
        <span>
          <ArrowLeftRight size={16} />
        </span>
      </span>
      <input
        className="ir-hidden-range"
        aria-label={label}
        aria-valuetext={pos + '% before'}
        type="range"
        min={0}
        max={100}
        step={1}
        value={pos}
        disabled={disabled}
        onChange={(e) => {
          if (!Number.isNaN(e.target.valueAsNumber)) set(Math.round(clamp(e.target.valueAsNumber, 0, 100)))
        }}
      />
    </div>
  )
}

export type Anchor =
  | 'top left'
  | 'top'
  | 'top right'
  | 'left'
  | 'center'
  | 'right'
  | 'bottom left'
  | 'bottom'
  | 'bottom right'
const anchors: Anchor[] = [
  'top left',
  'top',
  'top right',
  'left',
  'center',
  'right',
  'bottom left',
  'bottom',
  'bottom right',
]
export interface AlignmentGridProps extends ValueProps<Anchor> {
  label: string
  disabled?: boolean
}
export function AlignmentGrid({ label, disabled, ...props }: AlignmentGridProps) {
  const [selected, set] = useValue(props, 'center')
  const activeIndex = anchors.indexOf(selected)
  const focusIndex = activeIndex >= 0 ? activeIndex : 4
  const gridRef = useRef<HTMLDivElement>(null)
  const dotRefs = useRef<(HTMLElement | null)[]>([])

  function selectAnchor(item: Anchor, index: number) {
    if (disabled || item === selected) return
    set(item)
    respond(gridRef.current, 'glow')
    respond(dotRefs.current[index], 'pop')
  }

  return (
    <div
      className="iris ir-align"
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-disabled={disabled || undefined}
    >
      <div ref={gridRef}>
        {anchors.map((item, i) => (
          <ActionKey
            key={item}
            role="radio"
            aria-label={item}
            aria-checked={selected === item}
            tabIndex={i === focusIndex ? 0 : -1}
            disabled={disabled}
            onClick={() => selectAnchor(item, i)}
            onKeyDown={(e) => {
              if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
              const rtl = e.currentTarget.matches(':dir(rtl)')
              const right = rtl ? -1 : 1
              const offsets: Record<string, number> = {
                ArrowDown: 3,
                ArrowUp: -3,
                ArrowRight: right,
                ArrowLeft: -right,
                Home: -i,
                End: 8 - i,
              }
              if (!(e.key in offsets)) return
              e.preventDefault()
              const index = (i + 9 + offsets[e.key]) % 9
              selectAnchor(anchors[index], index)
              e.currentTarget.parentElement!.querySelectorAll('button')[index]?.focus()
            }}
          >
            <i
              ref={(node) => {
                dotRefs.current[i] = node
              }}
              aria-hidden
            />
          </ActionKey>
        ))}
      </div>
      <span>
        {label}
        <small key={selected} className="ir-muted ir-change">
          {selected}
        </small>
      </span>
    </div>
  )
}

export interface AspectRatioProps extends ValueProps<string> {
  label: string
  options: readonly string[]
  disabled?: boolean
}
export function AspectRatio({ label, options, disabled, ...props }: AspectRatioProps) {
  const [selected, set] = useValue(props, options[0] ?? '')
  const activeIndex = options.indexOf(selected)
  const focusIndex = activeIndex >= 0 ? activeIndex : 0

  function handleKeyDown(index: number, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || options.length < 2 || e.altKey || e.ctrlKey || e.metaKey) return
    const rtl = e.currentTarget.matches(':dir(rtl)')
    const forward = rtl ? -1 : 1
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      next = (index + options.length + (e.key === 'ArrowRight' ? forward : 1)) % options.length
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      next = (index + options.length - (e.key === 'ArrowLeft' ? forward : 1)) % options.length
    } else if (e.key === 'Home') {
      next = 0
    } else if (e.key === 'End') {
      next = options.length - 1
    }
    if (next < 0) return
    e.preventDefault()
    set(options[next])
    e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
  }

  return (
    <div
      className="iris ir-ratios"
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-disabled={disabled || undefined}
    >
      {options.map((option, i) => {
        const [w, h] = option.split(':').map(Number)
        const ratio = Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? w / h : 1
        return (
          <ActionKey
            key={`${i}-${option}`}
            role="radio"
            aria-checked={selected === option}
            tabIndex={i === focusIndex ? 0 : -1}
            disabled={disabled}
            onClick={() => set(option)}
            onKeyDown={(e) => handleKeyDown(i, e)}
          >
            <span aria-hidden>
              <i
                style={{
                  width: Math.max(4, 32 * Math.min(1, ratio)),
                  height: Math.max(4, 32 * Math.min(1, 1 / ratio)),
                }}
              />
            </span>
            {option}
          </ActionKey>
        )
      })}
    </div>
  )
}

export type Curve = [number, number, number, number]
export interface EasingEditorProps extends ValueProps<Curve> {
  label: string
  disabled?: boolean
}
export function EasingEditor({ label, disabled, ...props }: EasingEditorProps) {
  const [curve, set] = useValue<Curve>(props, [0.25, 0.1, 0.25, 1])
  const clamped: Curve = [
    round(clamp(Number.isFinite(curve?.[0]) ? curve[0] : 0.25)),
    round(clamp(Number.isFinite(curve?.[1]) ? curve[1] : 0.1)),
    round(clamp(Number.isFinite(curve?.[2]) ? curve[2] : 0.25)),
    round(clamp(Number.isFinite(curve?.[3]) ? curve[3] : 1)),
  ]
  const [a, b, c, d] = clamped
  const id = useId()
  const handle = useRef(0)
  const latestRef = useRef<Curve>(clamped)
  latestRef.current = clamped

  function update(i: number, x: number, y: number) {
    if (disabled) return
    const cur = latestRef.current
    const nx = round(clamp(x))
    const ny = round(clamp(y))
    if (cur[i] === nx && cur[i + 1] === ny) return
    const next: Curve = [...cur]
    next[i] = nx
    next[i + 1] = ny
    latestRef.current = next
    set(next)
  }

  const curveDrag = useSurfaceDrag(([x, y], start, e) => {
    if (start && e) {
      const target = e.target as HTMLElement
      if (target.dataset.handle === '0' || target.dataset.handle === '2') {
        handle.current = Number(target.dataset.handle)
      } else {
        const [ca, cb, cc, cd] = latestRef.current
        handle.current = Math.hypot(x - ca, y - 1 + cb) < Math.hypot(x - cc, y - 1 + cd) ? 0 : 2
      }
    }
    update(handle.current, x, 1 - y)
  }, disabled)

  return (
    <div
      className="iris ir-stack ir-studio-stack"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <Readout label={label}>{clamped.map((v) => v.toFixed(2)).join(' ')}</Readout>
      <div className="ir-curve" {...curveDrag}>
        <svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden>
          <path
            d="M0 100 L200 0"
            stroke="var(--iris-line)"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={'M0 100 L' + 200 * a + ' ' + 100 * (1 - b) + ' M200 0 L' + 200 * c + ' ' + 100 * (1 - d)}
            stroke="var(--iris-muted)"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={
              'M0 100 C' +
              200 * a +
              ' ' +
              100 * (1 - b) +
              ' ' +
              200 * c +
              ' ' +
              100 * (1 - d) +
              ' 200 0'
            }
            stroke="currentColor"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span className="ir-sr" id={id}>
          Use arrows to adjust both axes. Hold Shift for larger steps. Press Enter or Space to reset.
        </span>
        {[0, 2].map((i) => (
          <button
            type="button"
            key={i}
            data-handle={i}
            disabled={disabled}
            style={{ '--hx': clamped[i], '--hy': clamped[i + 1] } as CSSProperties}
            aria-label={
              (i ? 'End' : 'Start') +
              ' handle ' +
              clamped[i].toFixed(2) +
              ', ' +
              clamped[i + 1].toFixed(2)
            }
            aria-describedby={id}
            onKeyDown={(e) => {
              if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
              const n = e.shiftKey ? 0.1 : 0.01
              const delta: Record<string, Point> = {
                ArrowLeft: [-n, 0],
                ArrowRight: [n, 0],
                ArrowUp: [0, n],
                ArrowDown: [0, -n],
              }
              if (e.key in delta) {
                e.preventDefault()
                const [x, y] = delta[e.key]
                const cur = latestRef.current
                update(i, cur[i] + x, cur[i + 1] + y)
              }
            }}
            onClick={(e) => {
              if (!disabled && e.detail === 0) update(i, 0.25, i ? 1 : 0.1)
            }}
          />
        ))}
      </div>
    </div>
  )
}

export interface Layer {
  id: string
  label: string
  hidden?: boolean
  icon?: ReactNode
}
export interface LayerListProps extends ValueProps<Layer[]> {
  label: string
  disabled?: boolean
}
export function LayerList({ label, disabled, ...props }: LayerListProps) {
  const [layers, set] = useValue(props, [])
  const moveRefs = useRef(new Map<string, HTMLButtonElement>())

  function move(i: number, by: number) {
    const target = i + by
    if (disabled || target < 0 || target >= layers.length) return
    const moved = layers[i]
    const next = layers.slice()
    next.splice(target, 0, ...next.splice(i, 1))
    const hitsEdge = (by < 0 && target === 0) || (by > 0 && target === next.length - 1)
    if (hitsEdge) {
      flushSync(() => set(next))
      // When the active direction disables at the boundary, keep focus on the opposite move button.
      moveRefs.current.get(moved.id + ':' + (by < 0 ? 'down' : 'up'))?.focus()
    } else {
      set(next)
    }
  }

  return (
    <ol className="iris ir-layers" aria-label={label} data-disabled={disabled || undefined}>
      {layers.map((layer, i) => {
        const Icon = layer.hidden ? EyeOff : Eye
        return (
          <li key={layer.id}>
            <ActionKey
              disabled={disabled}
              aria-label={'Show ' + layer.label}
              aria-pressed={!layer.hidden}
              onClick={() => {
                if (disabled) return
                set(layers.map((l) => (l.id === layer.id ? { ...l, hidden: !l.hidden } : l)))
              }}
            >
              <Icon size={15} aria-hidden />
            </ActionKey>
            <span className="ir-label" data-faded={layer.hidden || undefined}>
              {layer.icon}
              <span className="ir-cut">{layer.label}</span>
            </span>
            <ActionKey
              ref={(node) => {
                const key = layer.id + ':up'
                if (node) moveRefs.current.set(key, node)
                else moveRefs.current.delete(key)
              }}
              disabled={disabled || !i}
              aria-label={'Move ' + layer.label + ' up'}
              onClick={() => move(i, -1)}
            >
              <ChevronUp size={14} aria-hidden />
            </ActionKey>
            <ActionKey
              ref={(node) => {
                const key = layer.id + ':down'
                if (node) moveRefs.current.set(key, node)
                else moveRefs.current.delete(key)
              }}
              disabled={disabled || i === layers.length - 1}
              aria-label={'Move ' + layer.label + ' down'}
              onClick={() => move(i, 1)}
            >
              <ChevronDown size={14} aria-hidden />
            </ActionKey>
          </li>
        )
      })}
    </ol>
  )
}
