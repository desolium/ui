import {
  useEffect,
  useId,
  useLayoutEffect,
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
  const draggingRef = useRef(false)
  const wallRef = useRef<'start' | 'end' | null>(null)

  if (!data.length) return <div className="iris ir-stack ir-data">{readout}</div>
  const values = data.map((d) => (Number.isFinite(d.value) ? d.value : 0))
  const min = Math.min(...values)
  const max = Math.max(...values)
  const x = (i: number) => (last ? (i * 256) / last : 128)
  const y = (v: number) => (max === min ? 36 : 68 - ((v - min) * 64) / (max - min))
  const line = values.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join(' ')
  const inspecting = hover !== null || focused || dragging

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

  function indexFromPointer(e: PointerEvent<HTMLDivElement>) {
    const b = e.currentTarget.getBoundingClientRect()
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
        onPointerDown={(e) => {
          if (!e.isPrimary || last < 1) return
          if (e.pointerType === 'mouse' && e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          holdSelection(e.currentTarget)
          draggingRef.current = true
          setDragging(true)
          clearEdge()
          const next = indexFromPointer(e)
          set(next)
          show(e.pointerType === 'mouse' ? next : null)
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || last < 1) return
          const next = indexFromPointer(e)
          if (draggingRef.current && e.currentTarget.hasPointerCapture(e.pointerId)) {
            set(next)
            if (e.pointerType === 'mouse') show(next)
          } else if (e.pointerType === 'mouse' && !e.buttons) {
            show(next)
          }
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary) return
          draggingRef.current = false
          setDragging(false)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onPointerCancel={(e) => {
          draggingRef.current = false
          setDragging(false)
          show(null)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onLostPointerCapture={() => {
          draggingRef.current = false
          setDragging(false)
        }}
        onPointerLeave={() => {
          if (!draggingRef.current) show(null)
        }}
      >
        <svg viewBox="0 0 256 76" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient x1="0" y1="0" x2="0" y2="1" id={id}>
              <stop offset="0%" stopColor="currentColor" stopOpacity=".2" />
              <stop offset="60%" stopColor="currentColor" stopOpacity=".06" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {data.length > 1 && <path d={`${line} L${x(last)} 76 L${x(0)} 76 Z`} fill={`url(#${id})`} />}
          {data.length > 1 && (
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path
            d={'M' + x(index) + ' 0V76'}
            stroke="var(--iris-muted)"
            strokeDasharray="2 3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <i aria-hidden style={{ left: (x(index) / 256) * 100 + '%', top: (y(values[index]) / 76) * 100 + '%' }} />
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

export type BarChartProps = ChartProps
export function BarChart(props: BarChartProps) {
  const { data } = props
  const { hover, current, last, show, set, describe } = useSeries(props)
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  const [edge, setEdge] = useState<'start' | 'end' | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const barsRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<'start' | 'end' | null>(null)

  const inspectIndex = hover !== null ? hover : focusIndex !== null ? focusIndex : current
  const inspecting = hover !== null || focusIndex !== null
  const activeItem = data[clamp(inspectIndex, 0, Math.max(0, last))]
  const peak = Math.max(0, ...data.map((d) => (Number.isFinite(d.value) ? d.value : 0)))
  const limit = peak > 0 ? peak : 1

  function clearEdge() {
    if (wallRef.current !== null) wallRef.current = null
    if (edge !== null) setEdge(null)
    if (announcement) setAnnouncement('')
  }

  function hitEdge(side: 'start' | 'end', direction: 1 | -1, isRepeat: boolean) {
    if (isRepeat && wallRef.current === side) return
    respond(barsRef.current, 'edgeX', direction)
    setEdge(side)
    if (wallRef.current !== side) {
      wallRef.current = side
      const target = side === 'start' ? data[0] : data[last]
      setAnnouncement((side === 'start' ? 'First bar: ' : 'Last bar: ') + describe(target))
    }
  }

  function moveFocus(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (last < 1 || e.altKey || e.ctrlKey || e.metaKey) return
    const dir = e.currentTarget.matches(':dir(rtl)') ? -1 : 1
    let next: number | null = null
    if (e.key === 'ArrowRight') next = clamp(i + dir, 0, last)
    else if (e.key === 'ArrowLeft') next = clamp(i - dir, 0, last)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = last
    if (next === null) return
    e.preventDefault()
    if (next === i) {
      if (i === 0 && (e.key === 'Home' || (dir === 1 ? e.key === 'ArrowLeft' : e.key === 'ArrowRight'))) {
        hitEdge('start', (dir === 1 ? -1 : 1) as 1 | -1, e.repeat)
      } else if (
        i === last &&
        (e.key === 'End' || (dir === 1 ? e.key === 'ArrowRight' : e.key === 'ArrowLeft'))
      ) {
        hitEdge('end', (dir === 1 ? 1 : -1) as 1 | -1, e.repeat)
      }
      return
    }
    clearEdge()
    e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
  }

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
          {data.map((d, i) => {
            const safeValue = Number.isFinite(d.value) ? d.value : 0
            return (
              <button
                type="button"
                key={i + '-' + d.label}
                {...pressFeedback}
                aria-label={
                  d.label + ' ' + (Number.isFinite(d.value) ? d.value + (props.unit ?? '') : 'no value')
                }
                aria-pressed={current === i}
                data-inspect={inspectIndex === i}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') show(i)
                }}
                onFocus={() => {
                  show(null)
                  setFocusIndex(i)
                }}
                onClick={() => {
                  clearEdge()
                  set(i)
                }}
                onKeyDown={(e) => moveFocus(e, i)}
              >
                <span className="ir-contact">
                  <i style={{ height: 100 * clamp(safeValue / limit) + '%' }} />
                </span>
                <small className="ir-cut">{d.label}</small>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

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
  const shown = props.data.map((d) => !hiddenLabels.includes(d.label))
  const safeValues = props.data.map((d, i) =>
    shown[i] && Number.isFinite(d.value) ? Math.max(0, d.value) : 0
  )
  // A hidden category hands its place to the first one that is still in the ring.
  const visible = (i: number) => (shown[i] ? i : Math.max(0, shown.indexOf(true)))
  const current = visible(series.current)
  const index = visible(series.index)
  const item = props.data[index]
  const total = safeValues.reduce((sum, v) => sum + v, 0)
  if (!total) return <div className="iris ir-stack ir-data">{readout}</div>
  const nonZero = safeValues.filter((v) => v > 0).length
  let offset = 0
  const tone = (i: number) => 1 - (0.62 * i) / Math.max(1, props.data.length - 1)

  function pickSlice(i: number) {
    if (i !== current) {
      set(i)
      respond(percentRef.current, 'pop')
    }
  }

  function moveFocus(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    let next: number | null = null
    if (e.key === 'ArrowDown') next = clamp(i + 1, 0, last)
    else if (e.key === 'ArrowUp') next = clamp(i - 1, 0, last)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = last
    if (next === null) return
    e.preventDefault()
    listRef.current?.querySelectorAll<HTMLButtonElement>('.ir-action')[next]?.focus()
  }
  function toggle(i: number, target: Element) {
    const { label } = props.data[i]
    const left = safeValues.filter((v, n) => n !== i && v > 0).length
    if (shown[i] && !left) {
      respond(target, 'refuse')
      setStatus('One category stays visible.')
      return
    }
    show(null)
    setHidden(shown[i] ? [...hiddenLabels, label] : hiddenLabels.filter((entry) => entry !== label))
    setStatus(label + (shown[i] ? ' hidden' : ' shown'))
    respond(percentRef.current, 'pop')
  }
  const activeValue = item && Number.isFinite(item.value) ? Math.max(0, item.value) : 0
  return (
    <div className="iris ir-donut" role="group" aria-label={props.label} onPointerLeave={() => show(null)}>
      <div className="ir-donut-ring">
        <svg viewBox="0 0 100 100" aria-hidden>
          {props.data.map((d, i) => {
            const part = (safeValues[i] / total) * 100
            const start = offset
            offset += part
            const gap = nonZero > 1 ? Math.min(1, part * 0.2) : 0
            if (part <= 0 && shown[i]) return null
            const arc = Math.max(0.01, part - gap)
            const midAngle = ((start + arc / 2) / 100) * Math.PI * 2 - Math.PI / 2
            const lift = nonZero > 1 && i === current ? 2.6 : 0
            const transform = lift
              ? `translate(${(Math.cos(midAngle) * lift).toFixed(2)}px, ${(Math.sin(midAngle) * lift).toFixed(2)}px)`
              : 'translate(0px, 0px)'
            return (
              <g key={i + '-' + d.label} className="ir-donut-slice" style={{ transform }}>
                <circle
                  cx="50"
                  cy="50"
                  r="41"
                  fill="none"
                  pathLength="100"
                  stroke="currentColor"
                  strokeWidth={i === index ? 12 : 8}
                  opacity={shown[i] ? tone(i) : 0}
                  pointerEvents={shown[i] ? undefined : 'none'}
                  strokeDasharray={arc + ' 100'}
                  strokeDashoffset={-start}
                  transform="rotate(-90 50 50)"
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') show(i)
                  }}
                  onClick={() => pickSlice(i)}
                />
              </g>
            )
          })}
        </svg>
        <span ref={percentRef} className="ir-value">
          {Math.round((activeValue / total) * 100)}%
        </span>
      </div>
      <div ref={listRef}>
        <span className="ir-sr" role="status">
          {status}
        </span>
        {props.data.map((d, i) => (
          <div key={i + '-' + d.label} className="ir-donut-row" data-off={!shown[i] || undefined}>
            <ActionKey
              aria-pressed={shown[i] && i === current}
              data-inspect={i === index}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && shown[i]) show(i)
              }}
              onFocus={() => show(null)}
              onClick={(e) => (shown[i] ? pickSlice(i) : toggle(i, e.currentTarget))}
              onKeyDown={(e) => moveFocus(e, i)}
            >
              <i style={{ opacity: tone(i) }} />
              <span className="ir-cut">{d.label}</span>
              <span className="ir-value">
                {Number.isFinite(d.value) ? d.value + (props.unit ?? '') : '—'}
              </span>
            </ActionKey>
            {props.data.length > 1 && (
              <button
                type="button"
                {...pressFeedback}
                className="ir-close ir-donut-eye"
                aria-label={(shown[i] ? 'Hide ' : 'Show ') + d.label}
                title={(shown[i] ? 'Hide ' : 'Show ') + d.label}
                onClick={(e) => toggle(i, e.currentTarget)}
              >
                {shown[i] ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export interface HeatmapProps extends ChartProps {
  rows?: number
}
export function Heatmap({ rows = 7, ...props }: HeatmapProps) {
  const { index, readout, current, set, show, last } = useSeries(props)
  const height = Number.isFinite(rows) ? clamp(Math.round(rows), 1, 24) : 7
  const peak = Math.max(0, ...props.data.map((d) => (Number.isFinite(d.value) ? d.value : 0)))
  const max = peak > 0 ? peak : 1
  const cols = Math.max(1, Math.ceil(props.data.length / height))
  return (
    <div className="iris ir-stack ir-data">
      {readout}
      {!!props.data.length && (
        <div
          role="group"
          aria-label={props.label}
          className="ir-heat"
          style={{
            gridTemplateRows: 'repeat(' + height + ',1fr)',
            aspectRatio: String(clamp(cols / height, 1.2, 4)),
          }}
          onPointerLeave={() => show(null)}
        >
          {props.data.map((d, i) => {
            const safeValue = Number.isFinite(d.value) ? d.value : 0
            return (
              <button
                key={i}
                type="button"
                aria-label={
                  d.label + ' ' + (Number.isFinite(d.value) ? d.value + (props.unit ?? '') : 'no value')
                }
                aria-pressed={i === current}
                tabIndex={i === current ? 0 : -1}
                data-inspect={i === index}
                onClick={() => set(i)}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') show(i)
                }}
                onFocus={() => show(null)}
                onKeyDown={(e) => {
                  if (e.altKey || e.ctrlKey || e.metaKey) return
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
                  e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
                }}
              >
                <i style={{ opacity: 0.09 + 0.91 * clamp(safeValue / max) }} />
              </button>
            )
          })}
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

  const column = columns.find((c) => c.key === sort.key)
  const indexed = rows.map((row, origin) => ({ row, origin }))
  const sorted = column
    ? [...indexed].sort((a, b) => {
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
          return (sort.down ? -1 : 1) * (nx - ny)
        }
        return (sort.down ? -1 : 1) * String(x).localeCompare(String(y), undefined, { numeric: true })
      })
    : indexed

  useLayoutEffect(() => {
    const before = flipRef.current
    flipRef.current = null
    if (!before || sort.count === 0) return
    const wrap = wrapRef.current
    if (!wrap || isReduced(wrap)) return
    const { top: visTop, bottom: visBottom } = visibleBounds(wrap)
    const visibleAfter: { origin: number; tr: HTMLTableRowElement; top: number }[] = []
    for (const { origin } of sorted) {
      const tr = rowRefs.current.get(origin)
      if (!tr) continue
      rowAnimsRef.current.get(tr)?.cancel()
      const rect = tr.getBoundingClientRect()
      if (rect.bottom > visTop && rect.top < visBottom) {
        visibleAfter.push({ origin, tr, top: rect.top })
        if (visibleAfter.length > 30) return
      }
    }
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
