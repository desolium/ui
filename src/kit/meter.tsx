import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import CircleX from 'lucide-react/icons/circle-x'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import { clamp } from './shared'

export interface MeterSegment {
  label: string
  value: number
}

interface MeterBaseProps {
  label: string
  max: number
  format?: (value: number) => string
  warnAt?: number
  detail?: ReactNode
  size?: 'default' | 'compact'
}

export type MeterProps =
  | (MeterBaseProps & { value: number; segments?: never })
  | (MeterBaseProps & { segments: readonly MeterSegment[]; value?: never })

function cleanNumber(n: number) {
  if (!Number.isFinite(n) || n === 0) return 0
  const rounded = Number(n.toPrecision(12))
  return Object.is(rounded, -0) ? 0 : rounded
}

function defaultFormat(value: number) {
  return String(cleanNumber(value))
}

// Collapse a repeated trailing unit ("7.2 GB" and "10 GB" -> "7.2 of 10 GB")
// while keeping distinct units ("512 MB of 10 GB") or prefixed symbols intact.
function formatPair(usedText: string, maxText: string) {
  const pattern = /^([+-]?\d(?:[\d.,\u00a0\u202f ]*\d)?)(\s+\S.*)$/
  const usedMatch = pattern.exec(usedText)
  const maxMatch = pattern.exec(maxText)
  if (usedMatch && maxMatch && usedMatch[2] === maxMatch[2]) {
    return `${usedMatch[1]} of ${maxText}`
  }
  return `${usedText} of ${maxText}`
}

export function Meter({
  label,
  value,
  segments,
  max,
  format = defaultFormat,
  warnAt = 0.9,
  detail,
  size = 'default',
}: MeterProps) {
  const baseId = useId()
  const labelId = `${baseId}-label`
  const hasDetail = detail !== undefined && detail !== null && detail !== false && detail !== ''
  const detailId = hasDetail ? `${baseId}-detail` : undefined

  const safeMax = typeof max === 'number' && Number.isFinite(max) && max > 0 ? cleanNumber(max) : 0
  const safeWarnAt =
    typeof warnAt === 'number' && Number.isFinite(warnAt) ? clamp(warnAt, 0, 1) : 0.9

  const hasSegments = Array.isArray(segments)
  const normalizedSegments = hasSegments
    ? segments.map((segment) => ({
        label: segment.label,
        value:
          typeof segment.value === 'number' && Number.isFinite(segment.value)
            ? cleanNumber(Math.max(0, segment.value))
            : 0,
      }))
    : null

  const total = normalizedSegments
    ? cleanNumber(normalizedSegments.reduce((sum, segment) => sum + segment.value, 0))
    : typeof value === 'number' && Number.isFinite(value)
      ? cleanNumber(Math.max(0, value))
      : 0

  // Enable fill transitions only after a value/max/segment change so initial mount stays still without a post-mount rerender.
  const signature = normalizedSegments
    ? `${safeMax}:${normalizedSegments.map((s) => `${s.label}=${s.value}`).join('|')}`
    : `${safeMax}:${total}`
  const [mountState, setMountState] = useState({ initial: signature, animated: false })
  if (!mountState.animated && mountState.initial !== signature) {
    setMountState({ initial: mountState.initial, animated: true })
  }
  const animated = mountState.animated

  const isFull = safeMax > 0 ? total >= safeMax : total > 0
  const isWarn =
    !isFull && safeMax > 0 && total > 0 && cleanNumber(total / safeMax) >= safeWarnAt
  const status = isFull ? 'full' : isWarn ? 'warn' : 'normal'
  const statusLabel = isFull ? 'Full' : isWarn ? 'Almost full' : null
  const [statusState, setStatusState] = useState({ status, changes: 0 })

  if (statusState.status !== status) {
    setStatusState({ status, changes: statusState.changes + 1 })
  }

  const usedText = format(total)
  const maxText = format(safeMax)
  const pairText = formatPair(usedText, maxText)
  const valueText = statusLabel ? `${pairText} used, ${statusLabel}` : `${pairText} used`
  const ariaValueNow = Math.min(total, safeMax)

  // When usage exceeds max, normalize segments against total so the bar stays within 100%.
  const denominator = Math.max(safeMax, total)
  const singleFraction = denominator > 0 ? total / denominator : 0

  let seenPositive = false

  return (
    <div
      className="iris ir-meter-root"
      data-size={size}
      data-status={status}
      data-animated={animated || undefined}
    >
      <div className="ir-meter-head">
        <span className="ir-meter-heading">
          <span id={labelId} className="ir-meter-label">
            {label}
          </span>
          {statusLabel && (
            <span
              key={statusState.changes}
              className={statusState.changes > 0 ? 'ir-meter-status ir-change' : 'ir-meter-status'}
              data-level={status}
            >
              {isFull ? (
                <CircleX size={size === 'compact' ? 12 : 13} aria-hidden="true" />
              ) : (
                <TriangleAlert size={size === 'compact' ? 12 : 13} aria-hidden="true" />
              )}
              <span>{statusLabel}</span>
            </span>
          )}
        </span>
        <span className="ir-value ir-meter-readout">{pairText}</span>
      </div>

      <div
        className="ir-meter-track"
        role="meter"
        aria-labelledby={labelId}
        aria-describedby={detailId}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={ariaValueNow}
        aria-valuetext={valueText}
      >
        {normalizedSegments ? (
          normalizedSegments.map((segment, index) => {
            const empty = segment.value <= 0
            const hasPrev = !empty && seenPositive
            if (!empty) seenPositive = true
            const fraction = denominator > 0 ? segment.value / denominator : 0
            return (
              <span
                key={`${index}-${segment.label}`}
                className="ir-meter-segment"
                data-pattern={index % 6}
                data-empty={empty || undefined}
                data-has-prev={hasPrev || undefined}
                style={{ '--ir-meter-part': `${fraction * 100}%` } as CSSProperties}
                aria-hidden="true"
              />
            )
          })
        ) : (
          <span
            className="ir-meter-segment"
            data-single="true"
            data-pattern={0}
            data-empty={total <= 0 || undefined}
            style={{ '--ir-meter-part': `${singleFraction * 100}%` } as CSSProperties}
            aria-hidden="true"
          />
        )}
      </div>

      {normalizedSegments && normalizedSegments.length > 0 && (
        <ul className="ir-meter-legend">
          {normalizedSegments.map((segment, index) => (
            <li key={`${index}-${segment.label}`} className="ir-meter-legend-item">
              <span className="ir-meter-swatch" data-pattern={index % 6} aria-hidden="true" />
              <span className="ir-meter-legend-label">{segment.label}</span>
              <span className="ir-value ir-meter-legend-value">{format(segment.value)}</span>
            </li>
          ))}
        </ul>
      )}

      {detailId && (
        <div id={detailId} className="ir-meter-detail">
          {detail}
        </div>
      )}
    </div>
  )
}
