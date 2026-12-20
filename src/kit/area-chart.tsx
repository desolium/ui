import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'
import { respond } from './respond'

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

function computeScale(values: readonly number[], minProp?: number, maxProp?: number) {
  const hasMin = minProp !== undefined && Number.isFinite(minProp)
  const hasMax = maxProp !== undefined && Number.isFinite(maxProp)
  const rawMin = values.length ? Math.min(...values) : 0
  const rawMax = values.length ? Math.max(...values) : 0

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
    const top = Math.max(lo, rawMax)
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
    const bot = Math.min(hi, rawMin)
    if (bot === hi) {
      const lo = clean(hi - 1)
      return { min: lo, max: hi, ticks: [lo, hi] }
    }
    const step = niceStep((hi - bot) / 2)
    const lo = clean(hi - step * 2)
    return { min: lo, max: hi, ticks: [lo, clean(hi - step), hi] }
  }

  const dataMin = Math.min(0, rawMin)
  const dataMax = Math.max(0, rawMax)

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
  const names = series.length
    ? series.slice(0, 2)
    : data.some((point) => point.values.length > 0)
      ? [label]
      : []

  const [hiddenNames, setHidden] = useValue<readonly string[]>(
    {
      value: hidden,
      defaultValue: defaultHidden,
      onValueChange: (next) => onHiddenChange?.([...next]),
    },
    NONE
  )
  const shown = names.map((name) => !hiddenNames.includes(name))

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
    const measure = () => {
      const next = Math.round(node.getBoundingClientRect().width)
      if (next > 0) setPlotWidth(next)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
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

  const finiteValues: number[] = []
  for (const point of data) {
    for (let s = 0; s < names.length; s++) {
      if (!shown[s]) continue
      const v = point.values[s]
      if (typeof v === 'number' && Number.isFinite(v)) finiteValues.push(v)
    }
  }

  const scale = computeScale(finiteValues, min, max)
  const span = scale.max - scale.min || 1
  const innerW = Math.max(1, plotWidth - PAD_X * 2)
  const innerH = Math.max(1, plotHeight - PAD_Y * 2)

  const xAt = (i: number) => (last > 0 ? PAD_X + (i / last) * innerW : PAD_X + innerW / 2)
  const yAt = (v: number) => PAD_Y + (1 - (v - scale.min) / span) * innerH
  const yZero = clamp(yAt(0), PAD_Y, plotHeight - PAD_Y)

  const primaryRuns = shown[0] ? buildRuns(data, 0, xAt, yAt) : []
  const secondaryRuns = shown[1] ? buildRuns(data, 1, xAt, yAt) : []

  const activePoint = data[activeIndex]
  const activeX = data.length ? xAt(activeIndex) : PAD_X
  const activeDots = activePoint
    ? names
        .map((name, s) => {
          const v = activePoint.values[s]
          if (!shown[s] || typeof v !== 'number' || !Number.isFinite(v)) return null
          return {
            name,
            value: v,
            seriesIndex: s,
            y: clamp(yAt(v), PAD_Y, plotHeight - PAD_Y),
          }
        })
        .filter((dot): dot is NonNullable<typeof dot> => dot !== null)
    : []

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

  function indexFromEvent(event: PointerEvent<HTMLDivElement>) {
    if (last <= 0) return 0
    const rect = event.currentTarget.getBoundingClientRect()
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
    const next = indexFromEvent(event)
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
      set(next)
      if (event.pointerType === 'mouse') setHover(next)
    } else if (event.pointerType === 'mouse' && !event.buttons) {
      setHover(next)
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
    setHover(null)
    setPinned(false)
    clearEdge()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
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

  const xLabels =
    data.length === 0
      ? []
      : data.length === 1
        ? [data[0].label]
        : data.length === 2
          ? [data[0].label, data[1].label]
          : [data[0].label, data[Math.floor(last / 2)].label, data[last].label]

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
            {scale.ticks.map((tick, i) => (
              <span key={'s' + i} className="ir-area-chart-ytick-sizer">
                {format(tick)}
              </span>
            ))}
            {scale.ticks.map((tick, i) => (
              <span
                key={i}
                className="ir-area-chart-ytick"
                style={{ top: (yAt(tick) / plotHeight) * 100 + '%' }}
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
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={() => {
              dragging.current = false
              pointerFocus.current = false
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
              <defs>
                {scale.min < 0 && scale.max > 0 ? (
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
                    y1={scale.max <= 0 ? '1' : '0'}
                    x2="0"
                    y2={scale.max <= 0 ? '0' : '1'}
                  >
                    <stop offset="0%" stopColor="currentColor" stopOpacity=".2" />
                    <stop offset="58%" stopColor="currentColor" stopOpacity=".06" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                )}
              </defs>

              {scale.ticks.map((tick, i) => {
                const y = yAt(tick)
                return (
                  <line
                    key={i}
                    x1={0}
                    y1={y}
                    x2={plotWidth}
                    y2={y}
                    className={tick === 0 ? 'ir-area-chart-grid ir-area-chart-zero' : 'ir-area-chart-grid'}
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}

              {primaryRuns.map((run, i) => {
                if (run.length < 2) return null
                const line = linePath(run)
                const area = `${line} L${run[run.length - 1].x.toFixed(2)} ${yZero.toFixed(2)} L${run[0].x.toFixed(2)} ${yZero.toFixed(2)} Z`
                return (
                  <g key={'p' + i}>
                    <path d={area} fill={`url(#${gradId})`} />
                    <path
                      d={line}
                      fill="none"
                      className="ir-area-chart-line-primary"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )
              })}

              {secondaryRuns.map((run, i) => {
                if (run.length < 2) return null
                return (
                  <path
                    key={'s' + i}
                    d={linePath(run)}
                    fill="none"
                    className="ir-area-chart-line-secondary"
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}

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

            {primaryRuns.map(
              (run, i) =>
                run.length === 1 && (
                  <i
                    key={'pdot' + i}
                    className="ir-area-chart-dot ir-area-chart-dot-primary"
                    style={{
                      left: (run[0].x / plotWidth) * 100 + '%',
                      top: (clamp(run[0].y, PAD_Y, plotHeight - PAD_Y) / plotHeight) * 100 + '%',
                    }}
                    aria-hidden
                  />
                )
            )}

            {secondaryRuns.map(
              (run, i) =>
                run.length === 1 && (
                  <i
                    key={'sdot' + i}
                    className="ir-area-chart-dot ir-area-chart-dot-secondary"
                    style={{
                      left: (run[0].x / plotWidth) * 100 + '%',
                      top: (clamp(run[0].y, PAD_Y, plotHeight - PAD_Y) / plotHeight) * 100 + '%',
                    }}
                    aria-hidden
                  />
                )
            )}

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
                style={{ left: tipPos.left, top: tipPos.top }}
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

          <div className="ir-area-chart-xaxis" data-count={xLabels.length} aria-hidden>
            {xLabels.map((text, i) => (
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
      )}
    </figure>
  )
}
