import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import ArrowDown from 'lucide-react/icons/arrow-down'
import ArrowUp from 'lucide-react/icons/arrow-up'
import ArrowUpDown from 'lucide-react/icons/arrow-up-down'
import Eye from 'lucide-react/icons/eye'
import EyeOff from 'lucide-react/icons/eye-off'
import { ActionKey, clamp, holdSelection, Readout, useValue, type ValueProps } from './shared'
import { Popover } from './overlays'
import { pressFeedback } from './press'
import { respond } from './respond'

const EASE = 'cubic-bezier(.2,.76,.2,1)'
const TABLE_COLLATOR = new Intl.Collator(undefined, { numeric: true })

function isReduced(node: Element | null | undefined) {
  return Boolean(
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      node?.closest('[data-motion=reduced]')
  )
}

export interface Datum {
  label: string
  value: number
}
export interface ChartProps extends ValueProps<number> {
  label: string
  data: readonly Datum[]
  unit?: string
}
function useSeries(props: ChartProps) {
  const last = props.data.length - 1
  const [picked, set] = useValue(props, Math.max(0, last))
  const [hover, show] = useState<number | null>(null)
  const safe = (n: number) => (last < 0 || !Number.isFinite(n) ? 0 : clamp(Math.round(n), 0, last))
  const current = safe(picked)
  const index = hover !== null ? safe(hover) : current
  const item = props.data[index]
  const describe = (v?: Datum) =>
    v ? v.label + ' · ' + (Number.isFinite(v.value) ? v.value + (props.unit ?? '') : '—') : 'No data'
  return {
    index,
    hover,
    current,
    set,
    show,
    last,
    item,
    describe,
    readout: <Readout label={props.label}>{describe(item)}</Readout>,
  }
}

const SparklineCurve = memo(function SparklineCurve({
  id,
  line,
  area,
}: {
  id: string
  line: string
  area: string
}) {
  return (
    <>
      <defs>
        <linearGradient x1="0" y1="0" x2="0" y2="1" id={id}>
          <stop offset="0%" stopColor="currentColor" stopOpacity=".2" />
          <stop offset="60%" stopColor="currentColor" stopOpacity=".06" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <path d={area} fill={`url(#${id})`} />}
      {line && (
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </>
  )
})

export type SparklineProps = ChartProps
export function Sparkline(props: SparklineProps) {
  const { data } = props
  const id = useId()
  const { index, hover, current, set, show, last, describe, readout } = useSeries(props)
  const [focused, setFocused] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [edge, setEdge] = useState<'start' | 'end' | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const plotRef = useRef<HTMLDivElement>(null)
  const rectRef = useRef<DOMRect | null>(null)
  const draggingRef = useRef(false)
  const wallRef = useRef<'start' | 'end' | null>(null)

  const geometry = useMemo(() => {
    const len = data.length
    if (!len) return null
    const values = new Array<number>(len)
    let min = Infinity
    let max = -Infinity
    for (let i = 0; i < len; i++) {
      const v = Number.isFinite(data[i].value) ? data[i].value : 0
      values[i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
    const maxIdx = len - 1
    const xs = new Array<number>(len)
    const ys = new Array<number>(len)
    const parts = new Array<string>(len)
    for (let i = 0; i < len; i++) {
      const xi = maxIdx ? (i * 256) / maxIdx : 128
      const yi = max === min ? 36 : 68 - ((values[i] - min) * 64) / (max - min)
      xs[i] = xi
      ys[i] = yi
      parts[i] = (i ? 'L' : 'M') + xi + ' ' + yi
    }
    const line = len > 1 ? parts.join(' ') : ''
    const area = len > 1 ? `${line} L${xs[maxIdx]} 76 L${xs[0]} 76 Z` : ''
    return { xs, ys, line, area }
  }, [data])

  if (!geometry) return <div className="iris ir-stack ir-data">{readout}</div>
  const inspecting = hover !== null || focused || dragging
  const activeX = geometry.xs[index]
  const activeY = geometry.ys[index]

  function clearEdge() {
    if (wallRef.current !== null) wallRef.current = null
    if (edge !== null) setEdge(null)
    if (announcement) setAnnouncement('')
  }

  function hitEdge(side: 'start' | 'end', direction: 1 | -1, isRepeat: boolean) {
    if (isRepeat && wallRef.current === side) return
    respond(plotRef.current, 'edgeX', direction)
    setEdge(side)
    if (wallRef.current !== side) {
      wallRef.current = side
      const target = side === 'start' ? data[0] : data[last]
      setAnnouncement((side === 'start' ? 'First point: ' : 'Last point: ') + describe(target))
    }
  }

  function indexFromPointer(e: PointerEvent<HTMLDivElement>, refreshRect = false) {
    const b = refreshRect || !rectRef.current ? (rectRef.current = e.currentTarget.getBoundingClientRect()) : rectRef.current
    if (b.width <= 0 || last < 1) return 0
    return clamp(Math.round(((e.clientX - b.left) * last) / b.width), 0, last)
  }

  return (
    <div className="iris ir-stack ir-data">
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      {readout}
      <div
        ref={plotRef}
        className="ir-plot"
        data-inspecting={inspecting || undefined}
        data-edge={edge ?? undefined}
        onPointerEnter={(e) => {
          rectRef.current = e.currentTarget.getBoundingClientRect()
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || last < 1) return
          if (e.pointerType === 'mouse' && e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          holdSelection(e.currentTarget)
          draggingRef.current = true
          setDragging(true)
          clearEdge()
          const next = indexFromPointer(e, true)
          set(next)
          show(e.pointerType === 'mouse' ? next : null)
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || last < 1) return
          const next = indexFromPointer(e)
          if (draggingRef.current && e.currentTarget.hasPointerCapture(e.pointerId)) {
            if (next !== current) set(next)
            if (e.pointerType === 'mouse' && next !== hover) show(next)
          } else if (e.pointerType === 'mouse' && !e.buttons) {
            if (next !== hover) show(next)
          }
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary) return
          draggingRef.current = false
          rectRef.current = null
          setDragging(false)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onPointerCancel={(e) => {
          draggingRef.current = false
          rectRef.current = null
          setDragging(false)
          show(null)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onLostPointerCapture={() => {
          draggingRef.current = false
          rectRef.current = null
          setDragging(false)
        }}
        onPointerLeave={() => {
          rectRef.current = null
          if (!draggingRef.current) show(null)
        }}
      >
        <svg viewBox="0 0 256 76" preserveAspectRatio="none" aria-hidden>
          <SparklineCurve id={id} line={geometry.line} area={geometry.area} />
          <path
            d={'M' + activeX + ' 0V76'}
            stroke="var(--iris-muted)"
            strokeDasharray="2 3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <i aria-hidden style={{ left: (activeX / 256) * 100 + '%', top: (activeY / 76) * 100 + '%' }} />
        <input
          type="range"
          className="ir-hidden-range"
          min={0}
          max={Math.max(last, 0)}
          value={current}
          aria-label={props.label}
          aria-valuetext={describe(data[current])}
          onChange={(e) => {
            clearEdge()
            if (!Number.isNaN(e.target.valueAsNumber)) set(e.target.valueAsNumber)
          }}
          onKeyDown={(e) => {
            show(null)
            if (last < 1) return
            const pushStart =
              e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'Home'
            const pushEnd =
              e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'End'
            if (pushStart && current === 0) {
              hitEdge('start', -1, e.repeat)
            } else if (pushEnd && current === last) {
              hitEdge('end', 1, e.repeat)
            }
          }}
          onFocus={() => {
            show(null)
            setFocused(true)
          }}
          onBlur={() => {
            setFocused(false)
            clearEdge()
          }}
          disabled={last < 1}
        />
      </div>
    </div>
  )
}

const BarItem = memo(function BarItem({
  index,
  label,
  value,
  unit,
  heightPct,
  pressed,
  inspected,
  onEnter,
  onFocusIndex,
  onPick,
  onKey,
}: {
  index: number
  label: string
  value: number
  unit?: string
  heightPct: number
  pressed: boolean
  inspected: boolean
  onEnter: (index: number) => void
  onFocusIndex: (index: number) => void
  onPick: (index: number) => void
  onKey: (e: KeyboardEvent<HTMLButtonElement>, index: number) => void
}) {
  return (
    <button
      type="button"
      {...pressFeedback}
      aria-label={label + ' ' + (Number.isFinite(value) ? value + (unit ?? '') : 'no value')}
      aria-pressed={pressed}
      data-inspect={inspected}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') onEnter(index)
      }}
      onFocus={() => onFocusIndex(index)}
      onClick={() => onPick(index)}
      onKeyDown={(e) => onKey(e, index)}
    >
      <span className="ir-contact">
        <i style={{ height: heightPct + '%' }} />
      </span>
      <small className="ir-cut">{label}</small>
    </button>
  )
})

export type BarChartProps = ChartProps
export function BarChart(props: BarChartProps) {
  const { data, unit } = props
  const { hover, current, last, show, set, describe } = useSeries(props)
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  const [edge, setEdge] = useState<'start' | 'end' | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const barsRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<'start' | 'end' | null>(null)
  const stateRef = useRef({ data, last, describe, set, edge, announcement })
  stateRef.current = { data, last, describe, set, edge, announcement }

  const inspectIndex = hover !== null ? hover : focusIndex !== null ? focusIndex : current
  const inspecting = hover !== null || focusIndex !== null
  const activeItem = data[clamp(inspectIndex, 0, Math.max(0, last))]

  const heights = useMemo(() => {
    let peak = 0
    for (let i = 0; i < data.length; i++) {
      const v = data[i].value
      if (Number.isFinite(v) && v > peak) peak = v
    }
    const limit = peak > 0 ? peak : 1
    return data.map((d) => 100 * clamp((Number.isFinite(d.value) ? d.value : 0) / limit))
  }, [data])

  const clearEdge = useCallback(() => {
    if (wallRef.current !== null) wallRef.current = null
    if (stateRef.current.edge !== null) setEdge(null)
    if (stateRef.current.announcement) setAnnouncement('')
  }, [])

  const hitEdge = useCallback((side: 'start' | 'end', direction: 1 | -1, isRepeat: boolean) => {
    if (isRepeat && wallRef.current === side) return
    respond(barsRef.current, 'edgeX', direction)
    setEdge(side)
    if (wallRef.current !== side) {
      wallRef.current = side
      const { data: items, last: maxIdx, describe: fmt } = stateRef.current
      const target = side === 'start' ? items[0] : items[maxIdx]
      setAnnouncement((side === 'start' ? 'First bar: ' : 'Last bar: ') + fmt(target))
    }
  }, [])

  const moveFocus = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
      const maxIdx = stateRef.current.last
      if (maxIdx < 1 || e.altKey || e.ctrlKey || e.metaKey) return
      const dir = e.currentTarget.matches(':dir(rtl)') ? -1 : 1
      let next: number | null = null
      if (e.key === 'ArrowRight') next = clamp(i + dir, 0, maxIdx)
      else if (e.key === 'ArrowLeft') next = clamp(i - dir, 0, maxIdx)
      else if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = maxIdx
      if (next === null) return
      e.preventDefault()
      if (next === i) {
        if (i === 0 && (e.key === 'Home' || (dir === 1 ? e.key === 'ArrowLeft' : e.key === 'ArrowRight'))) {
          hitEdge('start', (dir === 1 ? -1 : 1) as 1 | -1, e.repeat)
        } else if (
          i === maxIdx &&
          (e.key === 'End' || (dir === 1 ? e.key === 'ArrowRight' : e.key === 'ArrowLeft'))
        ) {
          hitEdge('end', (dir === 1 ? 1 : -1) as 1 | -1, e.repeat)
        }
        return
      }
      clearEdge()
      e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
    },
    [clearEdge, hitEdge]
  )

  const handleEnter = useCallback((i: number) => show(i), [show])
  const handleFocusIndex = useCallback(
    (i: number) => {
      show(null)
      setFocusIndex(i)
    },
    [show]
  )
  const handlePick = useCallback(
    (i: number) => {
      clearEdge()
      stateRef.current.set(i)
    },
    [clearEdge]
  )

  return (
    <div className="iris ir-stack ir-data">
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      <Readout label={props.label}>{describe(activeItem)}</Readout>
      {!!data.length && (
        <div
          ref={barsRef}
          className="ir-bars"
          role="group"
          aria-label={props.label}
          data-inspecting={inspecting || undefined}
          data-edge={edge ?? undefined}
          onPointerLeave={() => show(null)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setFocusIndex(null)
              clearEdge()
            }
          }}
        >
          {data.map((d, i) => (
            <BarItem
              key={i + '-' + d.label}
              index={i}
              label={d.label}
              value={d.value}
              unit={unit}
              heightPct={heights[i]}
              pressed={current === i}
              inspected={inspectIndex === i}
              onEnter={handleEnter}
              onFocusIndex={handleFocusIndex}
              onPick={handlePick}
              onKey={moveFocus}
            />
          ))}
        </div>
      )}
    </div>
  )
}

const DonutSlice = memo(function DonutSlice({
  index,
  start,
  arc,
  shown,
  tone,
  transform,
  inspected,
  onEnter,
  onPick,
}: {
  index: number
  start: number
  arc: number
  shown: boolean
  tone: number
  transform: string
  inspected: boolean
  onEnter: (index: number) => void
  onPick: (index: number) => void
}) {
  return (
    <g className="ir-donut-slice" style={{ transform }}>
      <circle
        cx="50"
        cy="50"
        r="41"
        fill="none"
        pathLength="100"
        stroke="currentColor"
        strokeWidth={inspected ? 12 : 8}
        opacity={shown ? tone : 0}
        pointerEvents={shown ? undefined : 'none'}
        strokeDasharray={arc + ' 100'}
        strokeDashoffset={-start}
        transform="rotate(-90 50 50)"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onEnter(index)
        }}
        onClick={() => onPick(index)}
      />
    </g>
  )
})

const DonutRow = memo(function DonutRow({
  index,
  label,
  value,
  unit,
  tone,
  shown,
  pressed,
  inspected,
  canHide,
  onEnter,
  onClearHover,
  onPick,
  onToggle,
  onKey,
}: {
  index: number
  label: string
  value: number
  unit?: string
  tone: number
  shown: boolean
  pressed: boolean
  inspected: boolean
  canHide: boolean
  onEnter: (index: number) => void
  onClearHover: () => void
  onPick: (index: number) => void
  onToggle: (index: number, target: Element) => void
  onKey: (e: KeyboardEvent<HTMLButtonElement>, index: number) => void
}) {
  return (
    <div className="ir-donut-row" data-off={!shown || undefined}>
      <ActionKey
        aria-pressed={pressed}
        data-inspect={inspected}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse' && shown) onEnter(index)
        }}
        onFocus={onClearHover}
        onClick={(e) => (shown ? onPick(index) : onToggle(index, e.currentTarget))}
        onKeyDown={(e) => onKey(e, index)}
      >
        <i style={{ opacity: tone }} />
        <span className="ir-cut">{label}</span>
        <span className="ir-value">{Number.isFinite(value) ? value + (unit ?? '') : '—'}</span>
      </ActionKey>
      {canHide && (
        <button
          type="button"
          {...pressFeedback}
          className="ir-close ir-donut-eye"
          aria-label={(shown ? 'Hide ' : 'Show ') + label}
          title={(shown ? 'Hide ' : 'Show ') + label}
          onClick={(e) => onToggle(index, e.currentTarget)}
        >
          {shown ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
        </button>
      )}
    </div>
  )
})

export interface DonutChartProps extends ChartProps {
  hidden?: readonly string[]
  defaultHidden?: readonly string[]
  onHiddenChange?: (hidden: string[]) => void
}
const NONE: readonly string[] = []
export function DonutChart({ hidden, defaultHidden, onHiddenChange, ...props }: DonutChartProps) {
  const series = useSeries(props)
  const { last, show, set, readout } = series
  const [hiddenLabels, setHidden] = useValue<readonly string[]>(
    { value: hidden, defaultValue: defaultHidden, onValueChange: (next) => onHiddenChange?.([...next]) },
    NONE
  )
  const [status, setStatus] = useState('')
  const percentRef = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const layout = useMemo(() => {
    const hiddenSet = new Set(hiddenLabels)
    const shown = props.data.map((d) => !hiddenSet.has(d.label))
    const safeValues = props.data.map((d, i) =>
      shown[i] && Number.isFinite(d.value) ? Math.max(0, d.value) : 0
    )
    let total = 0
    let nonZero = 0
    for (let i = 0; i < safeValues.length; i++) {
      total += safeValues[i]
      if (safeValues[i] > 0) nonZero++
    }
    const firstShown = Math.max(0, shown.indexOf(true))
    let offset = 0
    const denom = Math.max(1, props.data.length - 1)
    const slices = props.data.map((d, i) => {
      const part = total > 0 ? (safeValues[i] / total) * 100 : 0
      const start = offset
      offset += part
      const gap = nonZero > 1 ? Math.min(1, part * 0.2) : 0
      const arc = Math.max(0.01, part - gap)
      const midAngle = ((start + arc / 2) / 100) * Math.PI * 2 - Math.PI / 2
      const liftTransform =
        nonZero > 1
          ? `translate(${(Math.cos(midAngle) * 2.6).toFixed(2)}px, ${(Math.sin(midAngle) * 2.6).toFixed(2)}px)`
          : 'translate(0px, 0px)'
      return {
        label: d.label,
        value: d.value,
        part,
        start,
        arc,
        tone: 1 - (0.62 * i) / denom,
        liftTransform,
        shown: shown[i],
      }
    })
    return { shown, safeValues, total, nonZero, firstShown, slices }
  }, [props.data, hiddenLabels])

  const visible = (i: number) => (layout.shown[i] ? i : layout.firstShown)
  const current = visible(series.current)
  const index = visible(series.index)
  const item = props.data[index]

  const stateRef = useRef({
    current,
    last,
    set,
    show,
    data: props.data,
    shown: layout.shown,
    safeValues: layout.safeValues,
    hiddenLabels,
    setHidden,
  })
  stateRef.current = {
    current,
    last,
    set,
    show,
    data: props.data,
    shown: layout.shown,
    safeValues: layout.safeValues,
    hiddenLabels,
    setHidden,
  }

  const pickSlice = useCallback((i: number) => {
    if (i !== stateRef.current.current) {
      stateRef.current.set(i)
      respond(percentRef.current, 'pop')
    }
  }, [])

  const moveFocus = useCallback((e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const maxIdx = stateRef.current.last
    let next: number | null = null
    if (e.key === 'ArrowDown') next = clamp(i + 1, 0, maxIdx)
    else if (e.key === 'ArrowUp') next = clamp(i - 1, 0, maxIdx)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = maxIdx
    if (next === null) return
    e.preventDefault()
    listRef.current?.querySelectorAll<HTMLButtonElement>('.ir-action')[next]?.focus()
  }, [])

  const toggle = useCallback((i: number, target: Element) => {
    const { data, shown, safeValues, hiddenLabels: prevHidden, setHidden: commitHidden, show: setHover } =
      stateRef.current
    const { label } = data[i]
    let left = 0
    for (let n = 0; n < safeValues.length; n++) {
      if (n !== i && safeValues[n] > 0) {
        left = 1
        break
      }
    }
    if (shown[i] && !left) {
      respond(target, 'refuse')
      setStatus('One category stays visible.')
      return
    }
    setHover(null)
    commitHidden(shown[i] ? [...prevHidden, label] : prevHidden.filter((entry) => entry !== label))
    setStatus(label + (shown[i] ? ' hidden' : ' shown'))
    respond(percentRef.current, 'pop')
  }, [])

  const handleEnter = useCallback((i: number) => show(i), [show])
  const handleClearHover = useCallback(() => show(null), [show])

  if (!layout.total) return <div className="iris ir-stack ir-data">{readout}</div>
  const activeValue = item && Number.isFinite(item.value) ? Math.max(0, item.value) : 0

  return (
    <div className="iris ir-donut" role="group" aria-label={props.label} onPointerLeave={handleClearHover}>
      <div className="ir-donut-ring">
        <svg viewBox="0 0 100 100" aria-hidden>
          {layout.slices.map((slice, i) => {
            if (slice.part <= 0 && slice.shown) return null
            return (
              <DonutSlice
                key={i + '-' + slice.label}
                index={i}
                start={slice.start}
                arc={slice.arc}
                shown={slice.shown}
                tone={slice.tone}
                transform={i === current ? slice.liftTransform : 'translate(0px, 0px)'}
                inspected={i === index}
                onEnter={handleEnter}
                onPick={pickSlice}
              />
            )
          })}
        </svg>
        <span ref={percentRef} className="ir-value">
          {Math.round((activeValue / layout.total) * 100)}%
        </span>
      </div>
      <div ref={listRef}>
        <span className="ir-sr" role="status">
          {status}
        </span>
        {layout.slices.map((slice, i) => (
          <DonutRow
            key={i + '-' + slice.label}
            index={i}
            label={slice.label}
            value={slice.value}
            unit={props.unit}
            tone={slice.tone}
            shown={slice.shown}
            pressed={slice.shown && i === current}
            inspected={i === index}
            canHide={props.data.length > 1}
            onEnter={handleEnter}
            onClearHover={handleClearHover}
            onPick={pickSlice}
            onToggle={toggle}
            onKey={moveFocus}
          />
        ))}
      </div>
    </div>
  )
}

const HeatmapCell = memo(function HeatmapCell({
  index,
  ariaLabel,
  opacity,
  pressed,
  inspected,
}: {
  index: number
  ariaLabel: string
  opacity: number
  pressed: boolean
  inspected: boolean
}) {
  return (
    <button
      type="button"
      data-index={index}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      tabIndex={pressed ? 0 : -1}
      data-inspect={inspected}
    >
      <i style={{ opacity }} />
    </button>
  )
})

export interface HeatmapProps extends ChartProps {
  rows?: number
}
export function Heatmap({ rows = 7, ...props }: HeatmapProps) {
  const { index, hover, readout, current, set, show, last } = useSeries(props)
  const height = Number.isFinite(rows) ? clamp(Math.round(rows), 1, 24) : 7
  const cols = Math.max(1, Math.ceil(props.data.length / height))

  const cells = useMemo(() => {
    let peak = 0
    for (let i = 0; i < props.data.length; i++) {
      const v = props.data[i].value
      if (Number.isFinite(v) && v > peak) peak = v
    }
    const max = peak > 0 ? peak : 1
    const suffix = props.unit ?? ''
    return props.data.map((d) => {
      const finite = Number.isFinite(d.value)
      const safeValue = finite ? d.value : 0
      return {
        ariaLabel: d.label + ' ' + (finite ? d.value + suffix : 'no value'),
        opacity: 0.09 + 0.91 * clamp(safeValue / max),
      }
    })
  }, [props.data, props.unit])

  function cellIndex(target: EventTarget | null) {
    const button = target instanceof Element ? target.closest<HTMLButtonElement>('button[data-index]') : null
    if (!button) return null
    const parsed = Number(button.dataset.index)
    return Number.isInteger(parsed) ? parsed : null
  }

  return (
    <div className="iris ir-stack ir-data">
      {readout}
      {!!cells.length && (
        <div
          role="group"
          aria-label={props.label}
          className="ir-heat"
          style={{
            gridTemplateRows: 'repeat(' + height + ',1fr)',
            aspectRatio: String(clamp(cols / height, 1.2, 4)),
          }}
          onPointerOver={(e) => {
            if (e.pointerType !== 'mouse') return
            const next = cellIndex(e.target)
            if (next !== null && next !== hover) show(next)
          }}
          onPointerLeave={() => {
            if (hover !== null) show(null)
          }}
          onClick={(e) => {
            const next = cellIndex(e.target)
            if (next !== null) set(next)
          }}
          onFocusCapture={() => {
            if (hover !== null) show(null)
          }}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return
            const i = cellIndex(e.target)
            if (i === null) return
            const dir = e.currentTarget.matches(':dir(rtl)') ? -1 : 1
            const keys: Record<string, number> = {
              ArrowUp: -1,
              ArrowDown: 1,
              ArrowLeft: -height * dir,
              ArrowRight: height * dir,
              Home: -i,
              End: last - i,
            }
            if (!(e.key in keys)) return
            e.preventDefault()
            const next = clamp(i + keys[e.key], 0, last)
            set(next)
            e.currentTarget.querySelectorAll('button')[next]?.focus()
          }}
        >
          {cells.map((cell, i) => (
            <HeatmapCell
              key={i}
              index={i}
              ariaLabel={cell.ariaLabel}
              opacity={cell.opacity}
              pressed={i === current}
              inspected={i === index}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export interface DataTableProps {
  label: string
  columns: readonly { key: string; label: string; numeric?: boolean }[]
  rows: readonly Record<string, string | number>[]
  defaultSort?: string
}

function visibleBounds(wrap: HTMLElement) {
  const box = wrap.getBoundingClientRect()
  return {
    top: Math.max(0, box.top),
    bottom: Math.min(typeof window !== 'undefined' ? window.innerHeight : box.bottom, box.bottom),
  }
}

export function DataTable({ label, columns, rows, defaultSort }: DataTableProps) {
  const [sort, order] = useState({ key: defaultSort, down: false, count: 0 })
  const [announcement, setAnnouncement] = useState('')
  const wrapRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<number, HTMLTableRowElement>())
  const iconRefs = useRef(new Map<string, HTMLSpanElement>())
  const flipRef = useRef<Map<number, number> | null>(null)
  const rowAnimsRef = useRef(new WeakMap<Element, Animation>())

  const column = useMemo(() => columns.find((c) => c.key === sort.key), [columns, sort.key])
  const sorted = useMemo(() => {
    const indexed = rows.map((row, origin) => ({ row, origin }))
    if (!column) return indexed
    const dir = sort.down ? -1 : 1
    return indexed.sort((a, b) => {
      const x = a.row[column.key]
      const y = b.row[column.key]
      const xMissing = x === undefined || x === null || (typeof x === 'string' && x.trim() === '')
      const yMissing = y === undefined || y === null || (typeof y === 'string' && y.trim() === '')
      if (xMissing && yMissing) return 0
      if (xMissing) return 1
      if (yMissing) return -1
      if (column.numeric) {
        const nx = Number(x)
        const ny = Number(y)
        const xf = Number.isFinite(nx)
        const yf = Number.isFinite(ny)
        if (!xf && !yf) return 0
        if (!xf) return 1
        if (!yf) return -1
        return dir * (nx - ny)
      }
      return dir * TABLE_COLLATOR.compare(String(x), String(y))
    })
  }, [rows, column, sort.down])

  useLayoutEffect(() => {
    const before = flipRef.current
    flipRef.current = null
    if (!before || sort.count === 0) return
    const wrap = wrapRef.current
    if (!wrap || isReduced(wrap)) return
    // Pass 1: cancel active animations before reading layout so writes and reads never interleave.
    for (const { origin } of sorted) {
      const tr = rowRefs.current.get(origin)
      if (tr) rowAnimsRef.current.get(tr)?.cancel()
    }
    // Pass 2: read final positions of visible rows.
    const { top: visTop, bottom: visBottom } = visibleBounds(wrap)
    const visibleAfter: { origin: number; tr: HTMLTableRowElement; top: number }[] = []
    for (const { origin } of sorted) {
      const tr = rowRefs.current.get(origin)
      if (!tr) continue
      const rect = tr.getBoundingClientRect()
      if (rect.bottom > visTop && rect.top < visBottom) {
        visibleAfter.push({ origin, tr, top: rect.top })
        if (visibleAfter.length > 30) return
      }
    }
    // Pass 3: start FLIP animations.
    for (const { origin, tr, top } of visibleAfter) {
      const prevTop = before.get(origin)
      if (prevTop === undefined) continue
      const dy = prevTop - top
      if (Math.abs(dy) < 0.5) continue
      const anim = tr.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
        duration: 220,
        easing: EASE,
      })
      rowAnimsRef.current.set(tr, anim)
    }
  }, [sort.count])

  useEffect(() => {
    const rowsMap = rowRefs.current
    const anims = rowAnimsRef.current
    return () => {
      for (const tr of rowsMap.values()) anims.get(tr)?.cancel()
    }
  }, [])

  return (
    <div ref={wrapRef} className="iris ir-table-wrap">
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      <table className="ir-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => {
              const selected = c === column
              const Icon = selected ? (sort.down ? ArrowDown : ArrowUp) : ArrowUpDown
              const iconNode = (
                <span
                  className="ir-table-sort-icon"
                  ref={(el) => {
                    if (el) iconRefs.current.set(c.key, el)
                    else iconRefs.current.delete(c.key)
                  }}
                >
                  <Icon size={13} aria-hidden />
                </span>
              )
              return (
                <th
                  key={c.key}
                  scope="col"
                  data-number={c.numeric}
                  aria-sort={selected ? (sort.down ? 'descending' : 'ascending') : 'none'}
                >
                  <ActionKey
                    onClick={() => {
                      const nextDown = selected && !sort.down
                      const wrap = wrapRef.current
                      if (wrap && !isReduced(wrap)) {
                        const { top: visTop, bottom: visBottom } = visibleBounds(wrap)
                        const before = new Map<number, number>()
                        let visibleCount = 0
                        for (const { origin } of sorted) {
                          const tr = rowRefs.current.get(origin)
                          if (!tr) continue
                          const rect = tr.getBoundingClientRect()
                          if (rect.bottom > visTop && rect.top < visBottom) {
                            visibleCount++
                            if (visibleCount > 30) break
                            before.set(origin, rect.top)
                          }
                        }
                        flipRef.current = visibleCount > 0 && visibleCount <= 30 ? before : null
                      } else {
                        flipRef.current = null
                      }
                      order((prev) => ({
                        key: c.key,
                        down: selected && !prev.down,
                        count: prev.count + 1,
                      }))
                      setAnnouncement('Sorted by ' + c.label + ', ' + (nextDown ? 'descending' : 'ascending'))
                      respond(iconRefs.current.get(c.key), 'pop')
                    }}
                  >
                    {c.numeric && iconNode}
                    {c.label}
                    {!c.numeric && iconNode}
                  </ActionKey>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length ? (
            sorted.map(({ row, origin }) => (
              <tr
                key={origin}
                ref={(el) => {
                  if (el) rowRefs.current.set(origin, el)
                  else rowRefs.current.delete(origin)
                }}
              >
                {columns.map((c) => {
                  const cell = row[c.key]
                  return (
                    <td key={c.key} data-number={c.numeric}>
                      {typeof cell === 'number' && !Number.isFinite(cell) ? '—' : cell}
                    </td>
                  )
                })}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={Math.max(1, columns.length)} className="ir-muted">
                No rows
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export interface AvatarGroupProps {
  label: string
  people: readonly { name: string; photo?: string; detail?: ReactNode }[]
  limit?: number
}
function Avatar({ name, photo, decorative = false }: { name: string; photo?: string; decorative?: boolean }) {
  const [failed, fail] = useState('')
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => Array.from(n)[0] ?? '')
    .join('')
    .toUpperCase()
  return (
    <span className="ir-avatar" aria-hidden={decorative || undefined}>
      {photo && failed !== photo ? (
        <img src={photo} alt={decorative ? '' : name} onError={() => fail(photo)} />
      ) : (
        initials || '?'
      )}
    </span>
  )
}
export function AvatarGroup({ people, label, limit = 3 }: AvatarGroupProps) {
  const count = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 3
  if (!people.length) {
    return (
      <div className="iris ir-muted" role="group" aria-label={label}>
        No people
      </div>
    )
  }
  const noun = people.length === 1 ? 'person' : 'people'
  return (
    <Popover
      label={label}
      trigger={
        <button type="button" className="iris ir-people" {...pressFeedback}>
          <span className="ir-sr">
            {label}, {people.length} {noun}
          </span>
          <span className="ir-contact" aria-hidden>
            {people.slice(0, count).map((p, i) => (
              <Avatar key={i + '-' + p.name} {...p} decorative />
            ))}
            {people.length > count && (
              <span className="ir-avatar ir-avatar-more">+{people.length - count}</span>
            )}
          </span>
        </button>
      }
    >
      <ul className="ir-people-list">
        {people.map((p, i) => (
          <li className="ir-label" key={i + '-' + p.name}>
            <Avatar {...p} decorative />
            <span className="ir-people-person">
              {p.name}
              {p.detail && <small className="ir-muted">{p.detail}</small>}
            </span>
          </li>
        ))}
      </ul>
    </Popover>
  )
}
