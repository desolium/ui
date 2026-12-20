import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { ActionKey, clamp, holdSelection, useValue, type Tone } from './shared'
import { respond } from './respond'

export interface ScatterPoint {
  x: number
  y: number
  label?: string
  size?: number
}

export interface ScatterSeries {
  name: string
  data: readonly ScatterPoint[]
  tone?: Tone
}

export interface ScatterSelection {
  series: string
  point: ScatterPoint
  seriesIndex: number
  pointIndex: number
}

export interface ScatterPlotProps {
  label: string
  series: readonly ScatterSeries[]
  xLabel?: string
  yLabel?: string
  formatX?: (value: number) => string
  formatY?: (value: number) => string
  formatSize?: (value: number) => string
  sizeLabel?: string
  xMin?: number
  xMax?: number
  yMin?: number
  yMax?: number
  height?: number
  summary?: string
  hidden?: readonly string[]
  defaultHidden?: readonly string[]
  onHiddenChange?: (hidden: string[]) => void
  onSelect?: (selection: ScatterSelection) => void
}

interface PlottedPoint {
  id: string
  seriesIndex: number
  seriesName: string
  tone?: Tone
  shape: 0 | 1 | 2 | 3
  pointIndex: number
  point: ScatterPoint
  px: number
  py: number
  radius: number
}

const NONE: readonly string[] = []
const NICE_STEPS = [1, 2, 2.5, 3, 4, 5, 6, 8, 10]
const DEFAULT_RADIUS = 4.5
const MIN_BUBBLE = 4
const MAX_BUBBLE = 13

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

function computeAxisScale(values: readonly number[], minProp?: number, maxProp?: number) {
  const hasMin = minProp !== undefined && Number.isFinite(minProp)
  const hasMax = maxProp !== undefined && Number.isFinite(maxProp)
  const rawMin = values.length ? Math.min(...values) : 0
  const rawMax = values.length ? Math.max(...values) : 0

  if (hasMin && hasMax) {
    let lo = clean(Math.min(minProp!, maxProp!))
    let hi = clean(Math.max(minProp!, maxProp!))
    if (lo === hi) {
      const pad = lo === 0 ? 1 : niceStep(Math.abs(lo) * 0.25)
      lo = clean(lo - pad)
      hi = clean(hi + pad)
    }
    const mid = lo < 0 && hi > 0 ? 0 : clean((lo + hi) / 2)
    return { min: lo, max: hi, ticks: [lo, mid, hi] as const }
  }

  if (hasMin) {
    const lo = clean(minProp!)
    const top = Math.max(lo, rawMax)
    if (top === lo) {
      const pad = lo === 0 ? 1 : niceStep(Math.abs(lo) * 0.25)
      const hi = clean(lo + pad * 2)
      return { min: lo, max: hi, ticks: [lo, clean(lo + pad), hi] as const }
    }
    const step = niceStep((top - lo) / 2)
    const hi = clean(lo + step * 2)
    return { min: lo, max: hi, ticks: [lo, clean(lo + step), hi] as const }
  }

  if (hasMax) {
    const hi = clean(maxProp!)
    const bot = Math.min(hi, rawMin)
    if (bot === hi) {
      const pad = hi === 0 ? 1 : niceStep(Math.abs(hi) * 0.25)
      const lo = clean(hi - pad * 2)
      return { min: lo, max: hi, ticks: [lo, clean(hi - pad), hi] as const }
    }
    const step = niceStep((hi - bot) / 2)
    const lo = clean(hi - step * 2)
    return { min: lo, max: hi, ticks: [lo, clean(hi - step), hi] as const }
  }

  if (!values.length) {
    return { min: 0, max: 1, ticks: [0, 0.5, 1] as const }
  }

  // Single-point or identical-value guard: center the point cleanly inside a nice span.
  if (rawMin === rawMax) {
    if (rawMin === 0) {
      return { min: 0, max: 2, ticks: [0, 1, 2] as const }
    }
    const pad = niceStep(Math.abs(rawMin) * 0.5)
    const lo = clean(rawMin - pad)
    const hi = clean(rawMin + pad)
    return { min: lo, max: hi, ticks: [lo, clean(rawMin), hi] as const }
  }

  const rawSpan = rawMax - rawMin
  const step = niceStep(rawSpan / 3)
  const lo = clean(Math.floor(rawMin / step) * step)
  let hi = clean(Math.ceil(rawMax / step) * step)
  if (hi <= lo) hi = clean(lo + step * 2)
  const mid = lo < 0 && hi > 0 && Math.abs((lo + hi) / 2) < step * 0.25 ? 0 : clean((lo + hi) / 2)
  return { min: lo, max: hi, ticks: [lo, mid, hi] as const }
}

function placeReadout(
  px: number,
  py: number,
  radius: number,
  plotW: number,
  plotH: number,
  tipW: number,
  tipH: number
) {
  const margin = 6
  const hGap = Math.max(12, Math.ceil(radius) + 8)
  const vGap = Math.max(10, Math.ceil(radius) + 6)
  const maxLeft = Math.max(margin, plotW - tipW - margin)
  const maxTop = Math.max(margin, plotH - tipH - margin)
  const sideTop = clamp(py - tipH / 2, margin, maxTop)

  const rightX = px + hGap
  const leftX = px - hGap - tipW
  const fitsRight = rightX + tipW <= plotW - margin
  const fitsLeft = leftX >= margin

  if (px <= plotW / 2 && fitsRight) return { left: rightX, top: sideTop }
  if (px > plotW / 2 && fitsLeft) return { left: leftX, top: sideTop }
  if (fitsRight) return { left: rightX, top: sideTop }
  if (fitsLeft) return { left: leftX, top: sideTop }

  const centeredX = clamp(px - tipW / 2, margin, maxLeft)
  if (py - vGap - tipH >= margin) return { left: centeredX, top: py - vGap - tipH }
  if (py + vGap + tipH <= plotH - margin) return { left: centeredX, top: py + vGap }

  const top = Math.abs(margin + tipH / 2 - py) >= Math.abs(maxTop + tipH / 2 - py) ? margin : maxTop
  const left = px <= plotW / 2 ? maxLeft : margin
  return { left, top }
}

function renderShapeSvg(
  shape: 0 | 1 | 2 | 3,
  cx: number,
  cy: number,
  r: number,
  className: string
) {
  if (shape === 0) {
    return <circle cx={cx} cy={cy} r={r} className={className} data-shape="circle" />
  }
  if (shape === 1) {
    return <circle cx={cx} cy={cy} r={r} className={className} data-shape="ring" />
  }
  if (shape === 2) {
    const d = r * 1.24
    const pts = `${cx.toFixed(2)},${(cy - d).toFixed(2)} ${(cx + d).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + d).toFixed(2)} ${(cx - d).toFixed(2)},${cy.toFixed(2)}`
    return <polygon points={pts} className={className} data-shape="diamond" />
  }
  const s = r * 0.92
  return (
    <rect
      x={cx - s}
      y={cy - s}
      width={s * 2}
      height={s * 2}
      rx={Math.min(2, s * 0.3)}
      className={className}
      data-shape="square"
    />
  )
}

function SeriesSwatch({ shape, tone }: { shape: 0 | 1 | 2 | 3; tone?: Tone }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      className="ir-scatter-plot-swatch"
      data-tone={tone}
      aria-hidden="true"
    >
      {renderShapeSvg(shape, 6, 6, 3.6, 'ir-scatter-plot-swatch-mark')}
    </svg>
  )
}

export function ScatterPlot({
  label,
  series,
  xLabel,
  yLabel,
  formatX = defaultFormat,
  formatY = defaultFormat,
  formatSize = defaultFormat,
  sizeLabel = 'Size',
  xMin,
  xMax,
  yMin,
  yMax,
  height = 180,
  summary,
  hidden,
  defaultHidden,
  onHiddenChange,
  onSelect,
}: ScatterPlotProps) {
  const summaryId = useId()
  const glowId = useId()

  const [hiddenNames, setHidden] = useValue<readonly string[]>(
    {
      value: hidden,
      defaultValue: defaultHidden,
      onValueChange: (next) => onHiddenChange?.([...next]),
    },
    NONE
  )

  const shown = series.map((item) => !hiddenNames.includes(item.name))
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [edge, setEdge] = useState<'start' | 'end' | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [plotWidth, setPlotWidth] = useState(300)
  const [tipSize, setTipSize] = useState({ width: 124, height: 64 })

  const plotRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const pointerFocus = useRef(false)
  const wallRef = useRef<'start' | 'end' | null>(null)

  const plotHeight = Number.isFinite(height) ? Math.max(100, Math.round(height)) : 180

  useEffect(() => {
    const node = plotRef.current
    if (!node) return
    const measure = () => {
      const next = Math.round(node.getBoundingClientRect().width)
      if (next > 0) setPlotWidth(next)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [series.length])

  useEffect(() => {
    if (!pinned) return
    function release(event: globalThis.PointerEvent) {
      if (plotRef.current && !plotRef.current.contains(event.target as Node)) {
        setPinned(false)
      }
    }
    document.addEventListener('pointerdown', release)
    return () => document.removeEventListener('pointerdown', release)
  }, [pinned])

  const {
    hasAnyPoints,
    hasSizes,
    xScale,
    yScale,
    orderedPoints,
    xAt,
    yAt,
  } = useMemo(() => {
    const rawAll: {
      seriesIndex: number
      seriesName: string
      tone?: Tone
      shape: 0 | 1 | 2 | 3
      pointIndex: number
      point: ScatterPoint
    }[] = []
    let anyPoint = false

    for (let s = 0; s < series.length; s++) {
      const entry = series[s]
      const visible = !hiddenNames.includes(entry.name)
      for (let p = 0; p < entry.data.length; p++) {
        const pt = entry.data[p]
        if (typeof pt.x !== 'number' || !Number.isFinite(pt.x)) continue
        if (typeof pt.y !== 'number' || !Number.isFinite(pt.y)) continue
        anyPoint = true
        if (visible) {
          rawAll.push({
            seriesIndex: s,
            seriesName: entry.name,
            tone: entry.tone,
            shape: (s % 4) as 0 | 1 | 2 | 3,
            pointIndex: p,
            point: pt,
          })
        }
      }
    }

    const xs = rawAll.map((item) => item.point.x)
    const ys = rawAll.map((item) => item.point.y)
    const sizes = rawAll
      .map((item) => item.point.size)
      .filter((sz): sz is number => typeof sz === 'number' && Number.isFinite(sz) && sz >= 0)

    const hasSizeValues = sizes.length > 0
    const minSize = hasSizeValues ? Math.min(...sizes) : 0
    const maxSize = hasSizeValues ? Math.max(...sizes) : 0
    const sizeSpan = maxSize - minSize

    const padX = hasSizeValues ? 18 : 12
    const padY = hasSizeValues ? 18 : 12

    const nextXScale = computeAxisScale(xs, xMin, xMax)
    const nextYScale = computeAxisScale(ys, yMin, yMax)
    const xSpan = nextXScale.max - nextXScale.min || 1
    const ySpan = nextYScale.max - nextYScale.min || 1
    const innerW = Math.max(1, plotWidth - padX * 2)
    const innerH = Math.max(1, plotHeight - padY * 2)

    const mapX = (v: number) => clamp(padX + ((v - nextXScale.min) / xSpan) * innerW, padX, plotWidth - padX)
    const mapY = (v: number) =>
      clamp(padY + (1 - (v - nextYScale.min) / ySpan) * innerH, padY, plotHeight - padY)

    const mapRadius = (sz?: number) => {
      if (!hasSizeValues) return DEFAULT_RADIUS
      if (typeof sz !== 'number' || !Number.isFinite(sz) || sz < 0) return MIN_BUBBLE
      if (sizeSpan <= 0) return (MIN_BUBBLE + MAX_BUBBLE) / 2
      const norm = clamp((sz - minSize) / sizeSpan, 0, 1)
      return MIN_BUBBLE + Math.sqrt(norm) * (MAX_BUBBLE - MIN_BUBBLE)
    }

    const plotted: PlottedPoint[] = rawAll.map((item) => ({
      id: `${item.seriesIndex}-${item.pointIndex}`,
      seriesIndex: item.seriesIndex,
      seriesName: item.seriesName,
      tone: item.tone,
      shape: item.shape,
      pointIndex: item.pointIndex,
      point: item.point,
      px: mapX(item.point.x),
      py: mapY(item.point.y),
      radius: mapRadius(item.point.size),
    }))

    // Sort left-to-right by X, then Y ascending, so ArrowLeft / ArrowRight traversal feels natural.
    plotted.sort((a, b) => {
      if (a.point.x !== b.point.x) return a.point.x - b.point.x
      if (a.point.y !== b.point.y) return a.point.y - b.point.y
      if (a.seriesIndex !== b.seriesIndex) return a.seriesIndex - b.seriesIndex
      return a.pointIndex - b.pointIndex
    })

    return {
      hasAnyPoints: anyPoint,
      hasSizes: hasSizeValues,
      xScale: nextXScale,
      yScale: nextYScale,
      orderedPoints: plotted,
      xAt: mapX,
      yAt: mapY,
    }
  }, [series, hiddenNames, xMin, xMax, yMin, yMax, plotWidth, plotHeight])

  const last = orderedPoints.length - 1
  const safeSelected = last >= 0 ? clamp(selectedIndex, 0, last) : 0
  const activeIndex =
    hoverIndex !== null && last >= 0 ? clamp(hoverIndex, 0, last) : safeSelected
  const activeItem = orderedPoints[activeIndex] ?? null
  const inspecting = Boolean(activeItem && (hoverIndex !== null || focused || pinned))

  useEffect(() => {
    const node = tipRef.current
    if (!node) return
    const width = Math.ceil(node.offsetWidth)
    const heightPx = Math.ceil(node.offsetHeight)
    if (width > 0 && heightPx > 0) {
      setTipSize((prev) =>
        prev.width === width && prev.height === heightPx ? prev : { width, height: heightPx }
      )
    }
  }, [inspecting, activeIndex, plotWidth, series.length, hiddenNames])

  const tipPos =
    inspecting && activeItem
      ? placeReadout(
          activeItem.px,
          activeItem.py,
          activeItem.radius,
          plotWidth,
          plotHeight,
          tipSize.width,
          tipSize.height
        )
      : null

  function describeItem(item: PlottedPoint | null) {
    if (!item) return 'No data'
    const parts: string[] = []
    if (item.point.label) parts.push(item.point.label)
    if (series.length > 1) parts.push(item.seriesName)
    parts.push(`${xLabel ?? 'X'} ${formatX(item.point.x)}`)
    parts.push(`${yLabel ?? 'Y'} ${formatY(item.point.y)}`)
    if (typeof item.point.size === 'number' && Number.isFinite(item.point.size)) {
      parts.push(`${sizeLabel} ${formatSize(item.point.size)}`)
    }
    return parts.join(', ')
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
      const targetItem = side === 'start' ? orderedPoints[0] : orderedPoints[last]
      setAnnouncement(
        (side === 'start' ? 'First point: ' : 'Last point: ') + describeItem(targetItem ?? null)
      )
    }
  }

  function toggleSeries(index: number, target: Element) {
    if (shown[index] && shown.filter(Boolean).length === 1) {
      respond(target, 'refuse')
      setAnnouncement('One series stays visible.')
      return
    }
    const name = series[index].name
    const nextHidden = shown[index]
      ? [...hiddenNames, name]
      : hiddenNames.filter((entry) => entry !== name)
    setHidden(nextHidden)
    setHoverIndex(null)
    setAnnouncement(name + (shown[index] ? ' hidden' : ' shown'))
  }

  function nearestIndexFromEvent(event: PointerEvent<HTMLDivElement>) {
    if (!orderedPoints.length) return -1
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < orderedPoints.length; i++) {
      const pt = orderedPoints[i]
      const dist = Math.hypot(pt.px - px, pt.py - py)
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    }
    return best
  }

  function notifySelect(index: number) {
    const item = orderedPoints[index]
    if (!item || !onSelect) return
    onSelect({
      series: item.seriesName,
      point: item.point,
      seriesIndex: item.seriesIndex,
      pointIndex: item.pointIndex,
    })
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!orderedPoints.length || !event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    holdSelection(event.currentTarget)
    dragging.current = true
    pointerFocus.current = true
    setFocused(false)
    clearEdge()
    const next = nearestIndexFromEvent(event)
    if (next >= 0) {
      setSelectedIndex(next)
      if (event.pointerType === 'mouse') {
        setHoverIndex(next)
      } else {
        setHoverIndex(null)
        setPinned(true)
      }
      notifySelect(next)
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!orderedPoints.length || !event.isPrimary) return
    const next = nearestIndexFromEvent(event)
    if (next < 0) return
    if (dragging.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
      setSelectedIndex(next)
      if (event.pointerType === 'mouse') setHoverIndex(next)
    } else if (event.pointerType === 'mouse' && !event.buttons) {
      setHoverIndex(next)
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return
    dragging.current = false
    pointerFocus.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLDivElement>) {
    dragging.current = false
    pointerFocus.current = false
    setHoverIndex(null)
    setPinned(false)
    clearEdge()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current) return
    if (event.pointerType === 'mouse') setHoverIndex(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!orderedPoints.length) return
    if (event.key === 'Escape') {
      if (inspecting) {
        event.preventDefault()
        setHoverIndex(null)
        setPinned(false)
        setFocused(false)
        clearEdge()
      }
      return
    }
    if ((event.key === 'Enter' || event.key === ' ') && onSelect) {
      event.preventDefault()
      notifySelect(safeSelected)
      return
    }

    let next: number | null = null
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = clamp(safeSelected - 1, 0, last)
    else if (event.key === 'ArrowRight' || event.key === 'ArrowUp')
      next = clamp(safeSelected + 1, 0, last)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next === null) return

    event.preventDefault()
    setHoverIndex(null)
    setFocused(true)
    if (next === safeSelected) {
      if (last > 0) {
        if (
          safeSelected === 0 &&
          (event.key === 'ArrowLeft' || event.key === 'ArrowDown' || event.key === 'Home')
        ) {
          hitEdge('start', -1, event.repeat)
        } else if (
          safeSelected === last &&
          (event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'End')
        ) {
          hitEdge('end', 1, event.repeat)
        }
      }
      return
    }
    clearEdge()
    setSelectedIndex(next)
  }

  const hasLegend = series.length > 1

  return (
    <figure className="iris ir-scatter-plot" aria-label={label}>
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>

      <div className="ir-scatter-plot-head">
        <span className="ir-scatter-plot-title ir-cut">{label}</span>
        {hasLegend && (
          <div className="ir-scatter-plot-legend" role="group" aria-label={label + ' series'}>
            {series.map((entry, i) => (
              <ActionKey
                key={i + '-' + entry.name}
                className="ir-scatter-plot-legend-item"
                aria-pressed={shown[i]}
                title={(shown[i] ? 'Hide ' : 'Show ') + entry.name}
                onClick={(event) => toggleSeries(i, event.currentTarget)}
              >
                <SeriesSwatch shape={(i % 4) as 0 | 1 | 2 | 3} tone={entry.tone} />
                <span className="ir-cut">{entry.name}</span>
              </ActionKey>
            ))}
          </div>
        )}
      </div>

      {summary && (
        <p id={summaryId} className="ir-scatter-plot-summary">
          {summary}
        </p>
      )}

      {hasAnyPoints && orderedPoints.length > 0 ? (
        <div className="ir-scatter-plot-frame">
          {yLabel && (
            <span className="ir-scatter-plot-ylabel" aria-hidden="true">
              {yLabel}
            </span>
          )}

          <div className="ir-scatter-plot-yaxis" style={{ height: plotHeight }} aria-hidden="true">
            {yScale.ticks.map((tick, i) => (
              <span key={'s' + i} className="ir-scatter-plot-ytick-sizer">
                {formatY(tick)}
              </span>
            ))}
            {yScale.ticks.map((tick, i) => (
              <span
                key={i}
                className="ir-scatter-plot-ytick"
                style={{ top: (yAt(tick) / plotHeight) * 100 + '%' }}
              >
                {formatY(tick)}
              </span>
            ))}
          </div>

          <div
            ref={plotRef}
            className="ir-scatter-plot-canvas"
            data-edge={edge ?? undefined}
            style={{ height: plotHeight }}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-describedby={summary ? summaryId : undefined}
            aria-valuemin={0}
            aria-valuemax={Math.max(0, last)}
            aria-valuenow={safeSelected}
            aria-valuetext={describeItem(orderedPoints[safeSelected] ?? null)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onPointerLeave={handlePointerLeave}
            onFocus={() => {
              setHoverIndex(null)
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
              className="ir-scatter-plot-svg"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={glowId}>
                  <stop offset="0%" stopColor="currentColor" stopOpacity=".24" />
                  <stop offset="48%" stopColor="currentColor" stopOpacity=".07" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </radialGradient>
              </defs>

              {yScale.ticks.map((tick, i) => {
                const y = yAt(tick)
                return (
                  <line
                    key={'yg' + i}
                    x1={0}
                    y1={y}
                    x2={plotWidth}
                    y2={y}
                    className={
                      tick === 0
                        ? 'ir-scatter-plot-grid ir-scatter-plot-zero'
                        : 'ir-scatter-plot-grid'
                    }
                  />
                )
              })}

              {xScale.ticks.map((tick, i) => {
                const x = xAt(tick)
                return (
                  <line
                    key={'xg' + i}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={plotHeight}
                    className={
                      tick === 0
                        ? 'ir-scatter-plot-grid ir-scatter-plot-zero'
                        : 'ir-scatter-plot-grid'
                    }
                  />
                )
              })}

              {inspecting && activeItem && (
                <g className="ir-scatter-plot-crosshairs">
                  <line
                    x1={activeItem.px}
                    y1={0}
                    x2={activeItem.px}
                    y2={plotHeight}
                    className="ir-scatter-plot-crosshair"
                  />
                  <line
                    x1={0}
                    y1={activeItem.py}
                    x2={plotWidth}
                    y2={activeItem.py}
                    className="ir-scatter-plot-crosshair"
                  />
                </g>
              )}

              {orderedPoints.map((item, idx) => {
                if (inspecting && idx === activeIndex) return null
                return (
                  <g
                    key={item.id}
                    className="ir-scatter-plot-point"
                    data-tone={item.tone}
                    data-dim={inspecting || undefined}
                  >
                    {renderShapeSvg(
                      item.shape,
                      item.px,
                      item.py,
                      item.radius,
                      'ir-scatter-plot-mark'
                    )}
                  </g>
                )
              })}

              {inspecting && activeItem && (
                <g className="ir-scatter-plot-point ir-scatter-plot-point-active" data-tone={activeItem.tone}>
                  <circle
                    cx={activeItem.px}
                    cy={activeItem.py}
                    r={Math.max(20, activeItem.radius + 14)}
                    fill={`url(#${glowId})`}
                    className="ir-scatter-plot-halo"
                  />
                  {renderShapeSvg(
                    activeItem.shape,
                    activeItem.px,
                    activeItem.py,
                    activeItem.radius + 3,
                    'ir-scatter-plot-ring'
                  )}
                  {renderShapeSvg(
                    activeItem.shape,
                    activeItem.px,
                    activeItem.py,
                    activeItem.radius,
                    'ir-scatter-plot-mark'
                  )}
                </g>
              )}
            </svg>

            {inspecting && activeItem && tipPos && (
              <div
                ref={tipRef}
                className="ir-scatter-plot-readout"
                style={{ left: tipPos.left, top: tipPos.top }}
                aria-hidden="true"
              >
                {(activeItem.point.label || series.length > 1) && (
                  <span className="ir-scatter-plot-readout-head">
                    <SeriesSwatch shape={activeItem.shape} tone={activeItem.tone} />
                    <span className="ir-scatter-plot-readout-title">
                      {activeItem.point.label ?? activeItem.seriesName}
                    </span>
                    {activeItem.point.label && series.length > 1 && (
                      <span className="ir-scatter-plot-readout-series">{activeItem.seriesName}</span>
                    )}
                  </span>
                )}
                <span className="ir-scatter-plot-readout-row">
                  <span className="ir-scatter-plot-readout-key">{xLabel ?? 'X'}</span>
                  <span className="ir-scatter-plot-readout-val">{formatX(activeItem.point.x)}</span>
                </span>
                <span className="ir-scatter-plot-readout-row">
                  <span className="ir-scatter-plot-readout-key">{yLabel ?? 'Y'}</span>
                  <span className="ir-scatter-plot-readout-val">{formatY(activeItem.point.y)}</span>
                </span>
                {typeof activeItem.point.size === 'number' &&
                  Number.isFinite(activeItem.point.size) && (
                    <span className="ir-scatter-plot-readout-row">
                      <span className="ir-scatter-plot-readout-key">{sizeLabel}</span>
                      <span className="ir-scatter-plot-readout-val">
                        {formatSize(activeItem.point.size)}
                      </span>
                    </span>
                  )}
              </div>
            )}
          </div>

          <div className="ir-scatter-plot-xaxis" aria-hidden="true">
            {xScale.ticks.map((tick, i) => (
              <span key={i}>{formatX(tick)}</span>
            ))}
          </div>

          {xLabel && (
            <span className="ir-scatter-plot-xlabel" aria-hidden="true">
              {xLabel}
            </span>
          )}
        </div>
      ) : (
        <div className="ir-scatter-plot-empty" style={{ height: plotHeight }}>
          No data
        </div>
      )}

      {orderedPoints.length > 0 && (
        <div className="ir-sr">
          <table>
            <caption>{summary ? `${label}. ${summary}` : label}</caption>
            <thead>
              <tr>
                {series.length > 1 && <th scope="col">Series</th>}
                <th scope="col">Point</th>
                <th scope="col">{xLabel ?? 'X'}</th>
                <th scope="col">{yLabel ?? 'Y'}</th>
                {hasSizes && <th scope="col">{sizeLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {orderedPoints.map((item) => (
                <tr key={item.id}>
                  {series.length > 1 && <td>{item.seriesName}</td>}
                  <th scope="row">{item.point.label ?? `Point ${item.pointIndex + 1}`}</th>
                  <td>{formatX(item.point.x)}</td>
                  <td>{formatY(item.point.y)}</td>
                  {hasSizes && (
                    <td>
                      {typeof item.point.size === 'number' && Number.isFinite(item.point.size)
                        ? formatSize(item.point.size)
                        : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  )
}
