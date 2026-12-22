import { useId, useState, type ReactNode } from 'react'
import CircleCheck from 'lucide-react/icons/circle-check'
import CircleX from 'lucide-react/icons/circle-x'
import Info from 'lucide-react/icons/info'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import { clamp, type Tone } from './shared'

export type GaugeArc = 180 | 270
export type GaugeSize = 'small' | 'medium' | 'large'

export interface GaugeProps {
  label: string
  value: number
  min?: number
  max?: number
  unit?: string
  format?: (value: number) => string
  arc?: GaugeArc
  warnAt?: number
  target?: number
  tone?: Tone
  status?: string
  detail?: ReactNode
  size?: GaugeSize
}

interface GaugeTick {
  index: number
  t: number
  major: boolean
  x1: number
  y1: number
  x2: number
  y2: number
}

interface ArcGeometry {
  is270: boolean
  startDeg: number
  sweepDeg: number
  arcPath: string
  viewBox: string
  minPos: { x: number; y: number }
  maxPos: { x: number; y: number }
  ticks: readonly GaugeTick[]
}

const CX = 100
const CY = 92
const RADIUS = 74

function cleanNumber(n: number) {
  if (!Number.isFinite(n) || n === 0) return 0
  const rounded = Number(n.toPrecision(10))
  return Object.is(rounded, -0) ? 0 : rounded
}

function defaultFormat(value: number) {
  return String(cleanNumber(value))
}

function formatWithUnit(text: string, unit?: string) {
  if (!unit) return text
  return `${text}${unit.startsWith('%') || unit.startsWith('°') ? '' : ' '}${unit}`
}

function polar(deg: number, radius: number) {
  const rad = (deg * Math.PI) / 180
  return {
    x: CX + radius * Math.sin(rad),
    y: CY - radius * Math.cos(rad),
  }
}

function describeArc(startDeg: number, endDeg: number, radius: number) {
  const start = polar(startDeg, radius)
  const end = polar(endDeg, radius)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

function buildArcGeometry(arc: GaugeArc): ArcGeometry {
  const is270 = arc === 270
  const startDeg = is270 ? -135 : -90
  const endDeg = is270 ? 135 : 90
  const sweepDeg = endDeg - startDeg
  const tickCount = is270 ? 29 : 25
  const majorStep = is270 ? 7 : 6
  const ticks: GaugeTick[] = Array.from({ length: tickCount }, (_, i) => {
    const t = i / (tickCount - 1)
    const deg = startDeg + t * sweepDeg
    const major = i % majorStep === 0
    const inner = polar(deg, major ? 56 : 59)
    const outer = polar(deg, 63)
    return {
      index: i,
      t,
      major,
      x1: Number(inner.x.toFixed(2)),
      y1: Number(inner.y.toFixed(2)),
      x2: Number(outer.x.toFixed(2)),
      y2: Number(outer.y.toFixed(2)),
    }
  })

  return {
    is270,
    startDeg,
    sweepDeg,
    arcPath: describeArc(startDeg, endDeg, RADIUS),
    viewBox: is270 ? '0 0 200 168' : '0 0 200 118',
    minPos: polar(startDeg, RADIUS),
    maxPos: polar(endDeg, RADIUS),
    ticks,
  }
}

const GEOMETRY: Record<GaugeArc, ArcGeometry> = {
  180: buildArcGeometry(180),
  270: buildArcGeometry(270),
}

export function Gauge({
  label,
  value,
  min = 0,
  max = 100,
  unit,
  format = defaultFormat,
  arc = 180,
  warnAt,
  target,
  tone,
  status,
  detail,
  size = 'medium',
}: GaugeProps) {
  const baseId = useId()
  const labelId = `${baseId}-label`
  const hasDetail = detail !== undefined && detail !== null && detail !== false && detail !== ''
  const detailId = hasDetail ? `${baseId}-detail` : undefined

  const rawMin = typeof min === 'number' && Number.isFinite(min) ? cleanNumber(min) : 0
  const rawMax = typeof max === 'number' && Number.isFinite(max) ? cleanNumber(max) : 100
  const safeMin = Math.min(rawMin, rawMax)
  const safeMax = Math.max(rawMin, rawMax)
  const span = safeMax - safeMin

  const safeValue =
    typeof value === 'number' && Number.isFinite(value) ? cleanNumber(value) : safeMin
  const clampedValue = clamp(safeValue, safeMin, safeMax)
  const fraction = span > 0 ? clamp((clampedValue - safeMin) / span, 0, 1) : 0

  const geometry = arc === 270 ? GEOMETRY[270] : GEOMETRY[180]
  const { is270, startDeg, sweepDeg, arcPath, viewBox, minPos, maxPos, ticks } = geometry
  const needleDeg = startDeg + fraction * sweepDeg

  const hasWarnAt =
    typeof warnAt === 'number' && Number.isFinite(warnAt) && span > 0 && warnAt >= safeMin && warnAt <= safeMax
  const warnFraction = hasWarnAt ? clamp((warnAt - safeMin) / span, 0, 1) : null
  const warnDeg = warnFraction !== null ? startDeg + warnFraction * sweepDeg : null
  const crossedWarn = hasWarnAt && clampedValue >= warnAt
  const atLimit = hasWarnAt && clampedValue >= safeMax

  const hasTarget =
    typeof target === 'number' && Number.isFinite(target) && span > 0 && target >= safeMin && target <= safeMax
  const targetFraction = hasTarget ? clamp((target - safeMin) / span, 0, 1) : null
  const targetDeg = targetFraction !== null ? startDeg + targetFraction * sweepDeg : null

  const autoStatus = crossedWarn ? (atLimit ? 'Limit' : 'High') : null
  const visibleStatus = status ?? autoStatus
  const statusTone: Tone | undefined =
    tone ?? (crossedWarn ? (atLimit ? 'critical' : 'caution') : undefined)

  const [statusState, setStatusState] = useState({ status: visibleStatus, changes: 0 })
  if (statusState.status !== visibleStatus) {
    setStatusState({ status: visibleStatus, changes: statusState.changes + 1 })
  }

  const formattedValue = format(safeValue)
  const displayWithUnit = formatWithUnit(formattedValue, unit)
  const valueTextParts = [displayWithUnit]
  if (hasTarget) valueTextParts.push(`target ${formatWithUnit(format(cleanNumber(target)), unit)}`)
  if (visibleStatus) valueTextParts.push(visibleStatus)
  const valueText = valueTextParts.join(', ')

  const StatusIcon =
    statusTone === 'critical'
      ? CircleX
      : statusTone === 'positive'
        ? CircleCheck
        : statusTone === 'caution'
          ? TriangleAlert
          : statusTone === 'info'
            ? Info
            : null

  return (
    <div
      className="iris ir-gauge"
      data-arc={arc}
      data-size={size}
      data-warn={crossedWarn || undefined}
    >
      <div className="ir-gauge-head">
        <span id={labelId} className="ir-gauge-label ir-cut">
          {label}
        </span>
        {visibleStatus && (
          <span
            key={statusState.changes}
            className="ir-gauge-status"
            data-changed={statusState.changes > 0 || undefined}
            data-tone={statusTone}
          >
            {StatusIcon && <StatusIcon size={12} aria-hidden="true" />}
            <span>{visibleStatus}</span>
          </span>
        )}
      </div>

      <div
        className="ir-gauge-meter"
        role="meter"
        aria-labelledby={labelId}
        aria-describedby={detailId}
        aria-valuemin={safeMin}
        aria-valuemax={safeMax}
        aria-valuenow={clampedValue}
        aria-valuetext={valueText}
      >
        <svg viewBox={viewBox} className="ir-gauge-svg" aria-hidden="true">
          <g className="ir-gauge-ticks">
            {ticks.map((tick) => {
              const active = tick.t <= fraction + 1e-6 && fraction > 0
              return (
                <line
                  key={tick.index}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                  className="ir-gauge-tick"
                  data-major={tick.major || undefined}
                  data-active={active || undefined}
                />
              )
            })}
          </g>

          <path d={arcPath} className="ir-gauge-track" />

          <path
            d={arcPath}
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - fraction}
            className="ir-gauge-fill"
            data-empty={fraction <= 0 || undefined}
            data-tone={tone}
          />

          {warnDeg !== null && (
            <g
              className="ir-gauge-threshold"
              data-crossed={crossedWarn || undefined}
              style={{ transform: `rotate(${warnDeg}deg)` }}
            >
              <line x1={CX} y1={CY - RADIUS - 6} x2={CX} y2={CY - RADIUS + 6} />
            </g>
          )}

          {targetDeg !== null && (
            <g className="ir-gauge-target" style={{ transform: `rotate(${targetDeg}deg)` }}>
              <polygon
                points={`${CX},${CY - RADIUS - 5} ${CX - 3.5},${CY - RADIUS - 11} ${CX + 3.5},${CY - RADIUS - 11}`}
              />
            </g>
          )}

          <g
            className="ir-gauge-needle"
            data-tone={tone}
            style={{ transform: `rotate(${needleDeg}deg)` }}
          >
            <line x1={CX} y1={CY - RADIUS + 7} x2={CX} y2={CY - RADIUS + 16} className="ir-gauge-pointer" />
            <circle cx={CX} cy={CY - RADIUS} r={5} className="ir-gauge-pip" />
          </g>

          <text
            x={is270 ? minPos.x - 4 : minPos.x}
            y={is270 ? minPos.y + 16 : minPos.y + 18}
            textAnchor="middle"
            className="ir-gauge-bound"
          >
            {format(safeMin)}
          </text>
          <text
            x={is270 ? maxPos.x + 4 : maxPos.x}
            y={is270 ? maxPos.y + 16 : maxPos.y + 18}
            textAnchor="middle"
            className="ir-gauge-bound"
          >
            {format(safeMax)}
          </text>
        </svg>

        <div className="ir-gauge-readout" aria-hidden="true">
          <span className="ir-gauge-value">{formattedValue}</span>
          {unit && <span className="ir-gauge-unit">{unit}</span>}
        </div>
      </div>

      {detailId && (
        <div id={detailId} className="ir-gauge-detail">
          {detail}
        </div>
      )}
    </div>
  )
}
