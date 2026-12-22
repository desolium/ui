import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'
import { respond } from './respond'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface AreaPoint {
  label: string
  values: readonly number[]
}

export interface AreaChartProps extends ValueProps<number> {
  label: string
  data: readonly AreaPoint[]
  series: readonly string[]
  format?: (value: number) => string
  height?: number
  min?: number
  max?: number
  summary?: string
  hidden?: readonly string[]
  defaultHidden?: readonly string[]
  onHiddenChange?: (hidden: string[]) => void
}

const NONE: readonly string[] = []

const NICE_STEPS = [1, 2, 2.5, 3, 4, 5, 6, 8, 10]
const PAD_X = 6
const PAD_Y = 10

function clean(value: number) {
  if (!Number.isFinite(value)) return 0
  const rounded = Number(value.toPrecision(10))
  return Object.is(rounded, -0) ? 0 : rounded
}

function defaultFormat(value: number) {
  return String(clean(value))
}

function niceStep(raw: number) {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const base = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / base
  const mult = NICE_STEPS.find((step) => step >= norm - 1e-9) ?? 10
  return clean(mult * base)
}

function computeScale(rawMin: number, rawMax: number, hasValues: boolean, minProp?: number, maxProp?: number) {
  const hasMin = minProp !== undefined && Number.isFinite(minProp)
  const hasMax = maxProp !== undefined && Number.isFinite(maxProp)
  const loVal = hasValues ? rawMin : 0
  const hiVal = hasValues ? rawMax : 0

  if (hasMin && hasMax) {
    let lo = clean(Math.min(minProp!, maxProp!))
    let hi = clean(Math.max(minProp!, maxProp!))
    if (lo === hi) {
      lo = clean(lo - 1)
      hi = clean(hi + 1)
    }
    const mid = lo < 0 && hi > 0 ? 0 : clean((lo + hi) / 2)
    return { min: lo, max: hi, ticks: [lo, mid, hi] }
  }

  if (hasMin) {
    const lo = clean(minProp!)
    const top = Math.max(lo, hiVal)
    if (top === lo) {
      const hi = clean(lo + 1)
      return { min: lo, max: hi, ticks: [lo, hi] }
    }
    const step = niceStep((top - lo) / 2)
    const hi = clean(lo + step * 2)
    return { min: lo, max: hi, ticks: [lo, clean(lo + step), hi] }
  }

  if (hasMax) {
    const hi = clean(maxProp!)
    const bot = Math.min(hi, loVal)
    if (bot === hi) {
      const lo = clean(hi - 1)
      return { min: lo, max: hi, ticks: [lo, hi] }
    }
    const step = niceStep((hi - bot) / 2)
    const lo = clean(hi - step * 2)
    return { min: lo, max: hi, ticks: [lo, clean(hi - step), hi] }
  }

  const dataMin = Math.min(0, loVal)
  const dataMax = Math.max(0, hiVal)

  if (dataMin === 0 && dataMax === 0) {
    return { min: 0, max: 1, ticks: [0, 1] }
  }
  if (dataMin === 0) {
    const step = niceStep(dataMax / 2)
    const hi = clean(step * 2)
    return { min: 0, max: hi, ticks: [0, step, hi] }
  }
  if (dataMax === 0) {
    const step = niceStep(-dataMin / 2)
    const lo = clean(-step * 2)
    return { min: lo, max: 0, ticks: [lo, clean(-step), 0] }
  }
  const step = niceStep(Math.max(-dataMin, dataMax))
  return { min: clean(-step), max: step, ticks: [clean(-step), 0, step] }
}

interface Coord {
  x: number
  y: number
}

function buildRuns(
  data: readonly AreaPoint[],
  seriesIndex: number,
  xAt: (i: number) => number,
  yAt: (v: number) => number
) {
  const runs: Coord[][] = []
  let current: Coord[] = []
  for (let i = 0; i < data.length; i++) {
    const v = data[i].values[seriesIndex]
    if (typeof v === 'number' && Number.isFinite(v)) {
      current.push({ x: xAt(i), y: yAt(v) })
    } else if (current.length) {
      runs.push(current)
      current = []
    }
  }
  if (current.length) runs.push(current)
  return runs
}

function linePath(points: readonly Coord[]) {
  return points.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(2) + ' ' + p.y.toFixed(2)).join(' ')
}

function placeReadout(
  px: number,
  activeYs: readonly number[],
  plotW: number,
  plotH: number,
  tipW: number,
  tipH: number
) {
  const margin = 4
  const hGap = 12
  const vGap = 10
  const maxLeft = Math.max(margin, plotW - tipW - margin)
  const maxTop = Math.max(margin, plotH - tipH - margin)
  const refY = activeYs.length ? activeYs[0] : plotH / 2
  const sideTop = clamp(refY - tipH / 2, margin, maxTop)

  const rightX = px + hGap
  const leftX = px - hGap - tipW
  const fitsRight = rightX + tipW <= plotW - margin
  const fitsLeft = leftX >= margin

  if (px <= plotW / 2 && fitsRight) return { left: rightX, top: sideTop }
  if (px > plotW / 2 && fitsLeft) return { left: leftX, top: sideTop }
  if (fitsRight) return { left: rightX, top: sideTop }
  if (fitsLeft) return { left: leftX, top: sideTop }

  const centeredX = clamp(px - tipW / 2, margin, maxLeft)
  const minY = activeYs.length ? Math.min(...activeYs) : plotH / 2
  const maxY = activeYs.length ? Math.max(...activeYs) : plotH / 2

  if (minY - vGap - tipH >= margin) return { left: centeredX, top: minY - vGap - tipH }
  if (maxY + vGap + tipH <= plotH - margin) return { left: centeredX, top: maxY + vGap }
  if (activeYs.length === 2 && maxY - minY >= tipH + vGap * 2) {
    return { left: centeredX, top: (minY + maxY - tipH) / 2 }
  }

  const dist = (top: number) =>
    activeYs.length ? Math.min(...activeYs.map((y) => Math.abs(top + tipH / 2 - y))) : 0
  const top = dist(margin) >= dist(maxTop) ? margin : maxTop
  const left = px <= plotW / 2 ? maxLeft : margin
  return { left, top }
}

const AreaChartStaticSvg = memo(function AreaChartStaticSvg({
  gradId,
  plotWidth,
  plotHeight,
  scaleMin,
  scaleMax,
  yZero,
  gridLines,
  primaryPaths,
  secondaryPaths,
}: {
  gradId: string
  plotWidth: number
  plotHeight: number
  scaleMin: number
  scaleMax: number
  yZero: number
  gridLines: readonly { y: number; zero: boolean }[]
  primaryPaths: readonly { line: string; area: string }[]
  secondaryPaths: readonly string[]
}) {
  return (
    <>
      <defs>
        {scaleMin < 0 && scaleMax > 0 ? (
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity=".18" />
            <stop
              offset={Math.round((yZero / plotHeight) * 100) + '%'}
              stopColor="currentColor"
              stopOpacity=".01"
            />
            <stop offset="100%" stopColor="currentColor" stopOpacity=".18" />
          </linearGradient>
        ) : (
          <linearGradient
            id={gradId}
            x1="0"
            y1={scaleMax <= 0 ? '1' : '0'}
            x2="0"
            y2={scaleMax <= 0 ? '0' : '1'}
          >
            <stop offset="0%" stopColor="currentColor" stopOpacity=".2" />
            <stop offset="58%" stopColor="currentColor" stopOpacity=".06" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        )}
      </defs>

      {gridLines.map((line, i) => (
        <line
          key={i}
          x1={0}
          y1={line.y}
          x2={plotWidth}
          y2={line.y}
          className={line.zero ? 'ir-area-chart-grid ir-area-chart-zero' : 'ir-area-chart-grid'}
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {primaryPaths.map((p, i) => (
        <g key={'p' + i}>
          <path d={p.area} fill={`url(#${gradId})`} />
          <path
            d={p.line}
            fill="none"
            className="ir-area-chart-line-primary"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}

      {secondaryPaths.map((d, i) => (
        <path
          key={'s' + i}
          d={d}
          fill="none"
          className="ir-area-chart-line-secondary"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  )
})

const AreaChartTable = memo(function AreaChartTable({
  label,
  summary,
  names,
  data,
  format,
}: {
  label: string
  summary?: string
  names: readonly string[]
  data: readonly AreaPoint[]
  format: (value: number) => string
}) {
  return (
    <div className="ir-sr">
      <table>
        <caption>{summary ? `${label}. ${summary}` : label}</caption>
        <thead>
          <tr>
            <th scope="col">Point</th>
            {names.map((name, i) => (
              <th key={i + '-' + name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((point, i) => (
            <tr key={i + '-' + point.label}>
              <th scope="row">{point.label}</th>
              {names.map((_, s) => {
                const v = point.values[s]
                return <td key={s}>{typeof v === 'number' && Number.isFinite(v) ? format(v) : '—'}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})

export function AreaChart({
  label,
  data,
  series,
  format = defaultFormat,
  height = 140,
  min,
  max,
  summary,
  hidden,
  defaultHidden,
  onHiddenChange,
  ...valueProps
}: AreaChartProps) {
  const gradId = useId()
  const summaryId = useId()

  const names = useMemo(
    () =>
      series.length
        ? series.slice(0, 2)
        : data.some((point) => point.values.length > 0)
          ? [label]
          : [],
    [series, data, label]
  )

  const [hiddenNames, setHidden] = useValue<readonly string[]>(
    {
      value: hidden,
      defaultValue: defaultHidden,
      onValueChange: (next) => onHiddenChange?.([...next]),
    },
    NONE
  )
  const shown = useMemo(
    () => names.map((name) => !hiddenNames.includes(name)),
    [names, hiddenNames]
  )

  const last = data.length - 1
  const [picked, set] = useValue(valueProps, Math.max(0, last))
  const [hover, setHover] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [edge, setEdge] = useState<'start' | 'end' | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [plotWidth, setPlotWidth] = useState(280)
  const [tipSize, setTipSize] = useState({ width: 96, height: 42 })

  const plotRef = useRef<HTMLDivElement>(null)
  const plotRectRef = useRef<DOMRect | null>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const pointerFocus = useRef(false)
  const wallRef = useRef<'start' | 'end' | null>(null)

  const plotHeight = Number.isFinite(height) ? Math.max(80, Math.round(height)) : 140
  const safeCurrent = Number.isFinite(picked) ? clamp(Math.round(picked), 0, Math.max(0, last)) : 0
  const activeIndex = hover !== null ? clamp(hover, 0, Math.max(0, last)) : safeCurrent
  const inspecting = data.length > 0 && (hover !== null || focused || pinned)

  useEffect(() => {
    const node = plotRef.current
    if (!node) return
    if (typeof ResizeObserver === 'undefined') {
      const next = Math.round(node.getBoundingClientRect().width)
      if (next > 0) setPlotWidth(next)
      return
    }
    const observer = new ResizeObserver((entries) => {
      plotRectRef.current = null
      const width = entries[0]?.contentRect.width ?? 0
      const next = Math.round(width)
      if (next > 0) setPlotWidth((prev) => (prev === next ? prev : next))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [data.length])

  useEffect(() => {
    if (!pinned) return
    function release(event: globalThis.PointerEvent) {
      if (plotRef.current && !plotRef.current.contains(event.target as Node)) setPinned(false)
    }
    document.addEventListener('pointerdown', release)
    return () => document.removeEventListener('pointerdown', release)
  }, [pinned])

  const geom = useMemo(() => {
    let rawMin = Infinity
    let rawMax = -Infinity
    let hasValues = false
    for (let i = 0; i < data.length; i++) {
      const values = data[i].values
      for (let s = 0; s < names.length; s++) {
        if (!shown[s]) continue
        const v = values[s]
        if (typeof v === 'number' && Number.isFinite(v)) {
          hasValues = true
          if (v < rawMin) rawMin = v
          if (v > rawMax) rawMax = v
        }
      }
    }

    const scale = computeScale(rawMin, rawMax, hasValues, min, max)
    const span = scale.max - scale.min || 1
    const innerW = Math.max(1, plotWidth - PAD_X * 2)
    const innerH = Math.max(1, plotHeight - PAD_Y * 2)

    const xAt = (i: number) => (last > 0 ? PAD_X + (i / last) * innerW : PAD_X + innerW / 2)
    const yAt = (v: number) => PAD_Y + (1 - (v - scale.min) / span) * innerH
    const yZero = clamp(yAt(0), PAD_Y, plotHeight - PAD_Y)

    const primaryRuns = shown[0] ? buildRuns(data, 0, xAt, yAt) : []
    const secondaryRuns = shown[1] ? buildRuns(data, 1, xAt, yAt) : []

    const primaryPaths: { line: string; area: string }[] = []
    const primarySoloDots: { xPct: string; yPct: string }[] = []
    for (const run of primaryRuns) {
      if (run.length === 1) {
        primarySoloDots.push({
          xPct: (run[0].x / plotWidth) * 100 + '%',
          yPct: (clamp(run[0].y, PAD_Y, plotHeight - PAD_Y) / plotHeight) * 100 + '%',
        })
      } else if (run.length >= 2) {
        const line = linePath(run)
        const area = `${line} L${run[run.length - 1].x.toFixed(2)} ${yZero.toFixed(2)} L${run[0].x.toFixed(2)} ${yZero.toFixed(2)} Z`
        primaryPaths.push({ line, area })
      }
    }

    const secondaryPaths: string[] = []
    const secondarySoloDots: { xPct: string; yPct: string }[] = []
    for (const run of secondaryRuns) {
      if (run.length === 1) {
        secondarySoloDots.push({
          xPct: (run[0].x / plotWidth) * 100 + '%',
          yPct: (clamp(run[0].y, PAD_Y, plotHeight - PAD_Y) / plotHeight) * 100 + '%',
        })
      } else if (run.length >= 2) {
        secondaryPaths.push(linePath(run))
      }
    }

    const gridLines = scale.ticks.map((tick) => ({ y: yAt(tick), zero: tick === 0 }))
    const xLabels =
      data.length === 0
        ? []
        : data.length === 1
          ? [data[0].label]
          : data.length === 2
            ? [data[0].label, data[1].label]
            : [data[0].label, data[Math.floor(last / 2)].label, data[last].label]

    return {
      scale,
      xAt,
      yAt,
      yZero,
      gridLines,
      primaryPaths,
      primarySoloDots,
      secondaryPaths,
      secondarySoloDots,
      xLabels,
    }
  }, [data, names, shown, min, max, plotWidth, plotHeight, last])

  const activePoint = data[activeIndex]
  const activeX = data.length ? geom.xAt(activeIndex) : PAD_X
  const activeDots = activePoint
    ? names
        .map((name, s) => {
          const v = activePoint.values[s]
          if (!shown[s] || typeof v !== 'number' || !Number.isFinite(v)) return null
          return {
            name,
            value: v,
            seriesIndex: s,
            y: clamp(geom.yAt(v), PAD_Y, plotHeight - PAD_Y),
          }
        })
        .filter((dot): dot is NonNullable<typeof dot> => dot !== null)
    : []

  useBeforePaint(() => {
    if (!inspecting) return
    const node = tipRef.current
    if (!node) return
    const width = Math.ceil(node.offsetWidth)
    const heightPx = Math.ceil(node.offsetHeight)
    if (width > 0 && heightPx > 0) {
      setTipSize((prev) =>
        prev.width === width && prev.height === heightPx ? prev : { width, height: heightPx }
      )
    }
  }, [inspecting, activeIndex, plotWidth, names.length, hiddenNames])

  const tipPos = inspecting
    ? placeReadout(
        activeX,
        activeDots.map((dot) => dot.y),
        plotWidth,
        plotHeight,
        tipSize.width,
        tipSize.height
      )
    : null

  function describePoint(index: number) {
    const point = data[index]
    if (!point) return 'No data'
    if (!names.length) return point.label
    const parts = names.flatMap((name, s) => {
      if (!shown[s]) return []
      const v = point.values[s]
      const text = typeof v === 'number' && Number.isFinite(v) ? format(v) : 'no value'
      return names.length > 1 ? `${name} ${text}` : text
    })
    return `${point.label}, ${parts.join(', ')}`
  }

  // The axis follows the series that are left, so one of them always stays.
  function toggleSeries(index: number, target: Element) {
    if (shown[index] && shown.filter(Boolean).length === 1) {
      respond(target, 'refuse')
      setAnnouncement('One series stays visible.')
      return
    }
    const name = names[index]
    setHidden(shown[index] ? [...hiddenNames, name] : hiddenNames.filter((entry) => entry !== name))
    setAnnouncement(name + (shown[index] ? ' hidden' : ' shown'))
  }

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
      const targetIndex = side === 'start' ? 0 : last
      setAnnouncement((side === 'start' ? 'First point: ' : 'Last point: ') + describePoint(targetIndex))
    }
  }

  function indexFromEvent(event: PointerEvent<HTMLDivElement>, refreshRect = false) {
    if (last <= 0) return 0
    const rect =
      refreshRect || !plotRectRef.current
        ? (plotRectRef.current = event.currentTarget.getBoundingClientRect())
        : plotRectRef.current
    const usable = Math.max(1, rect.width - PAD_X * 2)
    const ratio = clamp((event.clientX - (rect.left + PAD_X)) / usable, 0, 1)
    return Math.round(ratio * last)
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!data.length || !event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    holdSelection(event.currentTarget)
    dragging.current = true
    pointerFocus.current = true
    setFocused(false)
    clearEdge()
    const next = indexFromEvent(event, true)
    set(next)
    if (event.pointerType === 'mouse') {
      setHover(next)
    } else {
      setHover(null)
      setPinned(true)
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!data.length || !event.isPrimary) return
    const next = indexFromEvent(event)
    if (dragging.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
      if (next !== safeCurrent) set(next)
      if (event.pointerType === 'mouse' && next !== hover) setHover(next)
    } else if (event.pointerType === 'mouse' && !event.buttons) {
      if (next !== hover) setHover(next)
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return
    dragging.current = false
    pointerFocus.current = false
    plotRectRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLDivElement>) {
    dragging.current = false
    pointerFocus.current = false
    plotRectRef.current = null
    setHover(null)
    setPinned(false)
    clearEdge()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    plotRectRef.current = null
    if (dragging.current) return
    if (event.pointerType === 'mouse') setHover(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!data.length || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') {
      if (inspecting) {
        event.preventDefault()
        setHover(null)
        setPinned(false)
        setFocused(false)
        clearEdge()
      }
      return
    }
    let next: number | null = null
    if (event.key === 'ArrowLeft') next = clamp(safeCurrent - 1, 0, last)
    else if (event.key === 'ArrowRight') next = clamp(safeCurrent + 1, 0, last)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    setHover(null)
    setFocused(true)
    if (next === safeCurrent) {
      if (last > 0) {
        if (safeCurrent === 0 && (event.key === 'ArrowLeft' || event.key === 'Home')) {
          hitEdge('start', -1, event.repeat)
        } else if (safeCurrent === last && (event.key === 'ArrowRight' || event.key === 'End')) {
          hitEdge('end', 1, event.repeat)
        }
      }
      return
    }
    clearEdge()
    set(next)
  }

  const hasLegend = names.length > 1

  return (
    <figure className="iris ir-area-chart" aria-label={label}>
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      <div className="ir-area-chart-head">
        <span className="ir-area-chart-title ir-cut">{label}</span>
        {hasLegend && (
          <div className="ir-area-chart-legend" role="group" aria-label={label + ' series'}>
            {names.map((name, i) => (
              <ActionKey
                key={i + '-' + name}
                className="ir-area-chart-legend-item"
                aria-pressed={shown[i]}
                title={(shown[i] ? 'Hide ' : 'Show ') + name}
                onClick={(event) => toggleSeries(i, event.currentTarget)}
              >
                <i className={i === 1 ? 'ir-area-chart-swatch-dashed' : 'ir-area-chart-swatch-solid'} />
                <span className="ir-cut">{name}</span>
              </ActionKey>
            ))}
          </div>
        )}
      </div>

      {summary && (
        <p id={summaryId} className="ir-area-chart-summary">
          {summary}
        </p>
      )}

      {data.length > 0 ? (
        <div className="ir-area-chart-frame">
          <div className="ir-area-chart-yaxis" style={{ height: plotHeight }} aria-hidden>
            {geom.scale.ticks.map((tick, i) => (
              <span key={'s' + i} className="ir-area-chart-ytick-sizer">
                {format(tick)}
              </span>
            ))}
            {geom.scale.ticks.map((tick, i) => (
              <span
                key={i}
                className="ir-area-chart-ytick"
                style={{ top: (geom.yAt(tick) / plotHeight) * 100 + '%' }}
              >
                {format(tick)}
              </span>
            ))}
          </div>

          <div
            ref={plotRef}
            className="ir-area-chart-plot"
            data-edge={edge ?? undefined}
            style={{ height: plotHeight }}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-describedby={summary ? summaryId : undefined}
            aria-valuemin={0}
            aria-valuemax={Math.max(0, last)}
            aria-valuenow={safeCurrent}
            aria-valuetext={describePoint(safeCurrent)}
            onPointerEnter={(e) => {
              plotRectRef.current = e.currentTarget.getBoundingClientRect()
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={() => {
              dragging.current = false
              pointerFocus.current = false
              plotRectRef.current = null
            }}
            onPointerLeave={handlePointerLeave}
            onFocus={() => {
              setHover(null)
              if (pointerFocus.current) {
                pointerFocus.current = false
                return
              }
              setFocused(true)
            }}
            onBlur={() => {
              pointerFocus.current = false
              setFocused(false)
              setPinned(false)
              clearEdge()
            }}
            onKeyDown={handleKeyDown}
          >
            <svg
              viewBox={`0 0 ${plotWidth} ${plotHeight}`}
              preserveAspectRatio="none"
              className="ir-area-chart-svg"
              aria-hidden
            >
              <AreaChartStaticSvg
                gradId={gradId}
                plotWidth={plotWidth}
                plotHeight={plotHeight}
                scaleMin={geom.scale.min}
                scaleMax={geom.scale.max}
                yZero={geom.yZero}
                gridLines={geom.gridLines}
                primaryPaths={geom.primaryPaths}
                secondaryPaths={geom.secondaryPaths}
              />

              {inspecting && (
                <line
                  x1={activeX}
                  y1={0}
                  x2={activeX}
                  y2={plotHeight}
                  className="ir-area-chart-crosshair"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {geom.primarySoloDots.map((dot, i) => (
              <i
                key={'pdot' + i}
                className="ir-area-chart-dot ir-area-chart-dot-primary"
                style={{ left: dot.xPct, top: dot.yPct }}
                aria-hidden
              />
            ))}

            {geom.secondarySoloDots.map((dot, i) => (
              <i
                key={'sdot' + i}
                className="ir-area-chart-dot ir-area-chart-dot-secondary"
                style={{ left: dot.xPct, top: dot.yPct }}
                aria-hidden
              />
            ))}

            {inspecting &&
              activeDots.map((dot) => (
                <i
                  key={dot.seriesIndex}
                  className={
                    dot.seriesIndex === 1
                      ? 'ir-area-chart-dot ir-area-chart-dot-secondary ir-area-chart-dot-active'
                      : 'ir-area-chart-dot ir-area-chart-dot-primary ir-area-chart-dot-active'
                  }
                  style={{
                    left: (activeX / plotWidth) * 100 + '%',
                    top: (dot.y / plotHeight) * 100 + '%',
                  }}
                  aria-hidden
                />
              ))}

            {inspecting && activePoint && tipPos && (
              <div
                ref={tipRef}
                className="ir-area-chart-readout"
                style={{ transform: `translate3d(${tipPos.left}px, ${tipPos.top}px, 0)` }}
                aria-hidden
              >
                <span className="ir-area-chart-readout-label">{activePoint.label}</span>
                {names.map((name, s) => {
                  if (!shown[s]) return null
                  const v = activePoint.values[s]
                  const text = typeof v === 'number' && Number.isFinite(v) ? format(v) : '—'
                  return (
                    <span key={s + '-' + name} className="ir-area-chart-readout-row">
                      {names.length > 1 && (
                        <>
                          <i
                            className={s === 1 ? 'ir-area-chart-swatch-dashed' : 'ir-area-chart-swatch-solid'}
                          />
                          <span className="ir-area-chart-readout-series">{name}</span>
                        </>
                      )}
                      <span className="ir-area-chart-readout-val">{text}</span>
                    </span>
                  )
                })}
              </div>
            )}
          </div>

          <div className="ir-area-chart-xaxis" data-count={geom.xLabels.length} aria-hidden>
            {geom.xLabels.map((text, i) => (
              <span key={i}>{text}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="ir-area-chart-empty" style={{ height: plotHeight }}>
          No data
        </div>
      )}

      {data.length > 0 && (
        <AreaChartTable label={label} summary={summary} names={names} data={data} format={format} />
      )}
    </figure>
  )
}
