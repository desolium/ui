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
import { ActionKey, clamp, holdSelection, useValue, type Tone } from './shared'
import { fromPointer } from './press'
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
const CELL_SIZE = 24
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

interface SpatialGrid {
  cols: number
  rows: number
  cells: number[][]
}

function buildSpatialGrid(points: readonly PlottedPoint[], width: number, height: number): SpatialGrid {
  const cols = Math.max(1, Math.ceil(width / CELL_SIZE))
  const rows = Math.max(1, Math.ceil(height / CELL_SIZE))
  const cells: number[][] = Array.from({ length: cols * rows }, () => [])
  for (let i = 0; i < points.length; i++) {
    const cx = clamp(Math.floor(points[i].px / CELL_SIZE), 0, cols - 1)
    const cy = clamp(Math.floor(points[i].py / CELL_SIZE), 0, rows - 1)
    cells[cy * cols + cx].push(i)
  }
  return { cols, rows, cells }
}

function findNearestPoint(
  points: readonly PlottedPoint[],
  grid: SpatialGrid,
  px: number,
  py: number
): number {
  if (!points.length) return -1
  const { cols, rows, cells } = grid
  const cx = clamp(Math.floor(px / CELL_SIZE), 0, cols - 1)
  const cy = clamp(Math.floor(py / CELL_SIZE), 0, rows - 1)
  const maxRing = Math.max(cx, cols - 1 - cx, cy, rows - 1 - cy)
  let best = -1
  let bestDistSq = Infinity

  const scanCell = (gx: number, gy: number) => {
    const bucket = cells[gy * cols + gx]
    for (let k = 0; k < bucket.length; k++) {
      const idx = bucket[k]
      const pt = points[idx]
      const dx = pt.px - px
      const dy = pt.py - py
      const dSq = dx * dx + dy * dy
      if (dSq < bestDistSq || (dSq === bestDistSq && idx < best)) {
        bestDistSq = dSq
        best = idx
      }
    }
  }

  for (let ring = 0; ring <= maxRing; ring++) {
    if (best !== -1 && ring >= 2) {
      const minPossible = (ring - 1) * CELL_SIZE
      if (minPossible * minPossible > bestDistSq) break
    }
    if (ring === 0) {
      scanCell(cx, cy)
      continue
    }
    const x0 = Math.max(0, cx - ring)
    const x1 = Math.min(cols - 1, cx + ring)
    if (cy - ring >= 0) {
      for (let x = x0; x <= x1; x++) scanCell(x, cy - ring)
    }
    if (cy + ring < rows) {
      for (let x = x0; x <= x1; x++) scanCell(x, cy + ring)
    }
    const yInner0 = Math.max(0, cy - ring + 1)
    const yInner1 = Math.min(rows - 1, cy + ring - 1)
    if (cx - ring >= 0) {
      for (let y = yInner0; y <= yInner1; y++) scanCell(cx - ring, y)
    }
    if (cx + ring < cols) {
      for (let y = yInner0; y <= yInner1; y++) scanCell(cx + ring, y)
    }
  }
  return best
}

function minMax(values: readonly number[]) {
  if (!values.length) return { min: 0, max: 0 }
  let min = values[0]
  let max = values[0]
  for (let i = 1; i < values.length; i++) {
    const v = values[i]
    if (v < min) min = v
    if (v > max) max = v
  }
  return { min, max }
}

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
  const { min: rawMin, max: rawMax } = minMax(values)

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

const ScatterGridLayer = memo(function ScatterGridLayer({
  xCoords,
  yCoords,
  plotWidth,
  plotHeight,
}: {
  xCoords: readonly { pos: number; zero: boolean }[]
  yCoords: readonly { pos: number; zero: boolean }[]
  plotWidth: number
  plotHeight: number
}) {
  return (
    <>
      {yCoords.map((tick, i) => (
        <line
          key={'yg' + i}
          x1={0}
          y1={tick.pos}
          x2={plotWidth}
          y2={tick.pos}
          className={
            tick.zero ? 'ir-scatter-plot-grid ir-scatter-plot-zero' : 'ir-scatter-plot-grid'
          }
        />
      ))}
      {xCoords.map((tick, i) => (
        <line
          key={'xg' + i}
          x1={tick.pos}
          y1={0}
          x2={tick.pos}
          y2={plotHeight}
          className={
            tick.zero ? 'ir-scatter-plot-grid ir-scatter-plot-zero' : 'ir-scatter-plot-grid'
          }
        />
      ))}
    </>
  )
})

const ScatterPointsLayer = memo(function ScatterPointsLayer({
  points,
}: {
  points: readonly PlottedPoint[]
}) {
  return (
    <>
      {points.map((item) => (
        <g key={item.id} className="ir-scatter-plot-point" data-tone={item.tone}>
          {renderShapeSvg(item.shape, item.px, item.py, item.radius, 'ir-scatter-plot-mark')}
        </g>
      ))}
    </>
  )
})

const ScatterDataTable = memo(function ScatterDataTable({
  points,
  seriesCount,
  label,
  summary,
  xLabel,
  yLabel,
  hasSizes,
  sizeLabel,
  formatX,
  formatY,
  formatSize,
}: {
  points: readonly PlottedPoint[]
  seriesCount: number
  label: string
  summary?: string
  xLabel?: string
  yLabel?: string
  hasSizes: boolean
  sizeLabel: string
  formatX: (value: number) => string
  formatY: (value: number) => string
  formatSize: (value: number) => string
}) {
  if (points.length === 0) return null
  return (
    <div className="ir-sr">
      <table>
        <caption>{summary ? `${label}. ${summary}` : label}</caption>
        <thead>
          <tr>
            {seriesCount > 1 && <th scope="col">Series</th>}
            <th scope="col">Point</th>
            <th scope="col">{xLabel ?? 'X'}</th>
            <th scope="col">{yLabel ?? 'Y'}</th>
            {hasSizes && <th scope="col">{sizeLabel}</th>}
          </tr>
        </thead>
        <tbody>
          {points.map((item) => (
            <tr key={item.id}>
              {seriesCount > 1 && <td>{item.seriesName}</td>}
              <th scope="row">{item.point.label ?? `Point ${item.pointIndex + 1}`}</th>
              <td>{formatX(item.point.x)}</td>
              <td>{formatY(item.point.y)}</td>
              {hasSizes && (
                <td>
                  {typeof item.point.size === 'number' &&
                  Number.isFinite(item.point.size) &&
                  item.point.size >= 0
                    ? formatSize(item.point.size)
                    : '—'}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})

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
  const dragPointerIdRef = useRef<number | null>(null)
  const pointerFocus = useRef(false)
  const wallRef = useRef<'start' | 'end' | null>(null)
  const plotBoxRef = useRef<{ left: number; top: number } | null>(null)
  const pendingMoveRef = useRef<{
    clientX: number
    clientY: number
    pointerType: string
    buttons: number
    pointerId: number
  } | null>(null)
  const rafRef = useRef(0)
  const releaseSelectionRef = useRef<(() => void) | null>(null)

  const plotHeight = Number.isFinite(height) ? Math.max(100, Math.round(height)) : 180

  const prepared = useMemo(() => {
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

    // Sort left-to-right by X, then Y ascending, so ArrowLeft / ArrowRight traversal feels natural.
    rawAll.sort((a, b) => {
      if (a.point.x !== b.point.x) return a.point.x - b.point.x
      if (a.point.y !== b.point.y) return a.point.y - b.point.y
      if (a.seriesIndex !== b.seriesIndex) return a.seriesIndex - b.seriesIndex
      return a.pointIndex - b.pointIndex
    })

    const xs: number[] = new Array(rawAll.length)
    const ys: number[] = new Array(rawAll.length)
    let hasSizeValues = false
    let minSize = Infinity
    let maxSize = -Infinity
    for (let i = 0; i < rawAll.length; i++) {
      const pt = rawAll[i].point
      xs[i] = pt.x
      ys[i] = pt.y
      const sz = pt.size
      if (typeof sz === 'number' && Number.isFinite(sz) && sz >= 0) {
        hasSizeValues = true
        if (sz < minSize) minSize = sz
        if (sz > maxSize) maxSize = sz
      }
    }
    if (!hasSizeValues) {
      minSize = 0
      maxSize = 0
    }

    const nextXScale = computeAxisScale(xs, xMin, xMax)
    const nextYScale = computeAxisScale(ys, yMin, yMax)

    return {
      hasAnyPoints: anyPoint,
      rawVisible: rawAll,
      hasSizes: hasSizeValues,
      minSize,
      sizeSpan: maxSize - minSize,
      xScale: nextXScale,
      yScale: nextYScale,
    }
  }, [series, hiddenNames, xMin, xMax, yMin, yMax])

  const hasPlot = prepared.hasAnyPoints && prepared.rawVisible.length > 0

  useEffect(() => {
    const node = plotRef.current
    if (!node || !hasPlot) return
    const measure = () => {
      const rect = node.getBoundingClientRect()
      const next = Math.round(rect.width)
      plotBoxRef.current = null
      if (next > 0) setPlotWidth((prev) => (prev === next ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasPlot])

  useEffect(() => {
    if (!pinned) return
    const doc = plotRef.current?.ownerDocument ?? document
    function release(event: globalThis.PointerEvent) {
      if (plotRef.current && !plotRef.current.contains(event.target as Node)) {
        setPinned(false)
      }
    }
    doc.addEventListener('pointerdown', release)
    return () => doc.removeEventListener('pointerdown', release)
  }, [pinned])

  useEffect(() => {
    if (hoverIndex === null) return
    const invalidate = () => {
      plotBoxRef.current = null
    }
    window.addEventListener('scroll', invalidate, { capture: true, passive: true })
    return () => window.removeEventListener('scroll', invalidate, { capture: true })
  }, [hoverIndex !== null])

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
      releaseSelectionRef.current?.()
    }
  }, [])

  const { orderedPoints, spatialGrid, yAt, xTickCoords, yTickCoords } = useMemo(() => {
    const { rawVisible, hasSizes, minSize, sizeSpan, xScale, yScale } = prepared
    const padX = hasSizes ? 18 : 12
    const padY = hasSizes ? 18 : 12
    const xSpan = xScale.max - xScale.min || 1
    const ySpan = yScale.max - yScale.min || 1
    const innerW = Math.max(1, plotWidth - padX * 2)
    const innerH = Math.max(1, plotHeight - padY * 2)

    const mapX = (v: number) =>
      clamp(padX + ((v - xScale.min) / xSpan) * innerW, padX, plotWidth - padX)
    const mapY = (v: number) =>
      clamp(padY + (1 - (v - yScale.min) / ySpan) * innerH, padY, plotHeight - padY)

    const mapRadius = (sz?: number) => {
      if (!hasSizes) return DEFAULT_RADIUS
      if (typeof sz !== 'number' || !Number.isFinite(sz) || sz < 0) return MIN_BUBBLE
      if (sizeSpan <= 0) return (MIN_BUBBLE + MAX_BUBBLE) / 2
      const norm = clamp((sz - minSize) / sizeSpan, 0, 1)
      return MIN_BUBBLE + Math.sqrt(norm) * (MAX_BUBBLE - MIN_BUBBLE)
    }

    const plotted: PlottedPoint[] = rawVisible.map((item) => ({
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

    return {
      orderedPoints: plotted,
      spatialGrid: buildSpatialGrid(plotted, plotWidth, plotHeight),
      yAt: mapY,
      xTickCoords: xScale.ticks.map((tick) => ({ pos: mapX(tick), zero: tick === 0 })),
      yTickCoords: yScale.ticks.map((tick) => ({ pos: mapY(tick), zero: tick === 0 })),
    }
  }, [prepared, plotWidth, plotHeight])

  const { hasSizes, xScale, yScale } = prepared

  const last = orderedPoints.length - 1
  const safeSelected = last >= 0 ? clamp(selectedIndex, 0, last) : 0
  const activeIndex =
    hoverIndex !== null && last >= 0 ? clamp(hoverIndex, 0, last) : safeSelected
  const activeItem = orderedPoints[activeIndex] ?? null
  const inspecting = Boolean(activeItem && (hoverIndex !== null || focused || pinned))

  useIsomorphicLayoutEffect(() => {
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
    if (
      typeof item.point.size === 'number' &&
      Number.isFinite(item.point.size) &&
      item.point.size >= 0
    ) {
      parts.push(`${sizeLabel} ${formatSize(item.point.size)}`)
    }
    return parts.join(', ')
  }

  function clearEdge() {
    if (wallRef.current !== null) wallRef.current = null
    setEdge((prev) => (prev !== null ? null : prev))
    setAnnouncement((prev) => (prev ? '' : prev))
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
    const name = series[index].name
    if (shown[index] && !shown.some((v, idx) => v && series[idx].name !== name)) {
      respond(target, 'refuse')
      setAnnouncement('One series stays visible.')
      return
    }
    const nextHidden = shown[index]
      ? [...hiddenNames, name]
      : hiddenNames.filter((entry) => entry !== name)
    setHidden(nextHidden)
    setHoverIndex(null)
    setAnnouncement(name + (shown[index] ? ' hidden' : ' shown'))
  }

  function measurePlotOrigin() {
    const rect = plotRef.current?.getBoundingClientRect()
    if (!rect) return null
    const origin = { left: rect.left, top: rect.top }
    plotBoxRef.current = origin
    return origin
  }

  function nearestIndexAt(clientX: number, clientY: number, useCached: boolean) {
    if (!orderedPoints.length) return -1
    const origin = (useCached ? plotBoxRef.current : null) ?? measurePlotOrigin()
    if (!origin) return -1
    return findNearestPoint(
      orderedPoints,
      spatialGrid,
      clientX - origin.left,
      clientY - origin.top
    )
  }

  function cancelPendingMove() {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    pendingMoveRef.current = null
  }

  function endDragState() {
    dragging.current = false
    dragPointerIdRef.current = null
    pointerFocus.current = false
    releaseSelectionRef.current?.()
    releaseSelectionRef.current = null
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

  function applyPointerMove(move: {
    clientX: number
    clientY: number
    pointerType: string
    buttons: number
    pointerId: number
  }) {
    if (!orderedPoints.length) return
    const next = nearestIndexAt(move.clientX, move.clientY, true)
    if (next < 0) return
    if (dragging.current && dragPointerIdRef.current === move.pointerId) {
      setSelectedIndex(next)
      if (move.pointerType === 'mouse') setHoverIndex(next)
    } else if (move.pointerType === 'mouse' && !move.buttons) {
      setHoverIndex(next)
    }
  }

  const applyPointerMoveRef = useRef(applyPointerMove)
  applyPointerMoveRef.current = applyPointerMove

  function flushPendingMove() {
    rafRef.current = 0
    const move = pendingMoveRef.current
    pendingMoveRef.current = null
    if (!move) return
    applyPointerMoveRef.current(move)
  }

  function handlePointerEnter(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse') measurePlotOrigin()
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!orderedPoints.length || !event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    measurePlotOrigin()
    fromPointer(event.currentTarget)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic pointer events may not carry an active pointer id.
    }
    releaseSelectionRef.current?.()
    releaseSelectionRef.current = holdSelection(event.currentTarget)
    cancelPendingMove()
    dragging.current = true
    dragPointerIdRef.current = event.pointerId
    pointerFocus.current = true
    setFocused(false)
    clearEdge()
    const next = nearestIndexAt(event.clientX, event.clientY, true)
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
    pendingMoveRef.current = {
      clientX: event.clientX,
      clientY: event.clientY,
      pointerType: event.pointerType,
      buttons: event.buttons,
      pointerId: event.pointerId,
    }
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(flushPendingMove)
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return
    if (dragging.current && dragPointerIdRef.current === event.pointerId && pendingMoveRef.current) {
      const move = pendingMoveRef.current
      cancelPendingMove()
      applyPointerMove(move)
    }
    endDragState()
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      // Ignore if capture was already released.
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLDivElement>) {
    cancelPendingMove()
    endDragState()
    plotBoxRef.current = null
    setHoverIndex(null)
    setPinned(false)
    clearEdge()
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      // Ignore if capture was already released.
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current) return
    if (event.pointerType === 'mouse') {
      cancelPendingMove()
      plotBoxRef.current = null
      setHoverIndex(null)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!orderedPoints.length || event.altKey || event.ctrlKey || event.metaKey) return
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

      {hasPlot ? (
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
            onPointerEnter={handlePointerEnter}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={() => {
              cancelPendingMove()
              endDragState()
            }}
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

              <ScatterGridLayer
                xCoords={xTickCoords}
                yCoords={yTickCoords}
                plotWidth={plotWidth}
                plotHeight={plotHeight}
              />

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

              <g className="ir-scatter-plot-points" data-dim={inspecting || undefined}>
                <ScatterPointsLayer points={orderedPoints} />
              </g>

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
                  Number.isFinite(activeItem.point.size) &&
                  activeItem.point.size >= 0 && (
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

      <ScatterDataTable
        points={orderedPoints}
        seriesCount={series.length}
        label={label}
        summary={summary}
        xLabel={xLabel}
        yLabel={yLabel}
        hasSizes={hasSizes}
        sizeLabel={sizeLabel}
        formatX={formatX}
        formatY={formatY}
        formatSize={formatSize}
      />
    </figure>
  )
}
