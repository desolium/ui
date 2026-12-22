import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import ArrowDown from 'lucide-react/icons/arrow-down'
import ArrowRight from 'lucide-react/icons/arrow-right'
import ArrowUp from 'lucide-react/icons/arrow-up'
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

export interface StatCardProps {
  label: string
  value: string | number
  unit?: string
  change?: number
  better?: 'up' | 'down'
  period?: string
  trend?: readonly number[]
  icon?: ReactNode
  href?: string
  /** Drop the frame and background, for content that already sits on a panel. */
  plain?: boolean
}

function formatPercent(value: number) {
  const abs = Math.abs(value)
  const rounded = Number(abs.toPrecision(10))
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

const TrendLine = memo(function TrendLine({ values }: { values: readonly number[] }) {
  const gradId = useId()
  const w = 120
  const h = 32
  const padY = 4
  const padX = 2
  const innerW = w - padX * 2
  const innerH = h - padY * 2

  const paths = useMemo(() => {
    const finite: number[] = []
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < values.length; i++) {
      const v = values[i]
      if (typeof v === 'number' && Number.isFinite(v)) {
        finite.push(v)
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
    }
    if (!finite.length) return null
    if (finite.length === 1) return { single: true as const }
    const span = hi - lo
    const last = finite.length - 1
    const parts = new Array<string>(finite.length)
    let firstX = ''
    let lastX = ''
    for (let i = 0; i < finite.length; i++) {
      const x = (padX + (i / last) * innerW).toFixed(2)
      const y = (span === 0 ? h / 2 : padY + (1 - (finite[i] - lo) / span) * innerH).toFixed(2)
      if (i === 0) firstX = x
      if (i === last) lastX = x
      parts[i] = (i ? 'L' : 'M') + x + ' ' + y
    }
    const line = parts.join(' ')
    const area = `${line} L${lastX} ${h} L${firstX} ${h} Z`
    return { single: false as const, line, area }
  }, [values])

  if (!paths) return null

  if (paths.single) {
    return (
      <span className="ir-stat-card-trend" aria-hidden>
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
          <line
            x1={padX}
            y1={h / 2}
            x2={w - padX}
            y2={h / 2}
            className="ir-stat-card-trend-line"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </span>
    )
  }

  return (
    <span className="ir-stat-card-trend" aria-hidden>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity=".18" />
            <stop offset="60%" stopColor="currentColor" stopOpacity=".05" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={paths.area} fill={`url(#${gradId})`} />
        <path d={paths.line} fill="none" className="ir-stat-card-trend-line" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  )
})

export function StatCard({
  label,
  value,
  unit,
  change,
  better = 'up',
  period,
  trend,
  icon,
  href,
  plain,
}: StatCardProps) {
  const valueRef = useRef<HTMLSpanElement>(null)
  const changeRef = useRef<HTMLSpanElement>(null)
  const resolveAnimRef = useRef<Animation | null>(null)
  const prevRef = useRef({ value, unit, change })

  useLayoutEffect(() => {
    const prev = prevRef.current
    const valueChanged = !Object.is(prev.value, value) || !Object.is(prev.unit, unit)
    const changeChanged = !Object.is(prev.change, change)
    prevRef.current = { value, unit, change }
    if (!valueChanged && !changeChanged) return

    if (valueChanged) {
      const el = valueRef.current
      if (el && !isReduced(el)) {
        resolveAnimRef.current?.cancel()
        resolveAnimRef.current = el.animate(
          [
            { opacity: 0.35, filter: 'blur(4px)', transform: 'translateY(3px)' },
            { opacity: 1, filter: 'blur(0px)', transform: 'none' },
          ],
          { duration: 120, easing: EASE }
        )
      }
    }
    if (valueChanged || changeChanged) {
      respond(changeRef.current, 'pop')
    }
  }, [value, unit, change])

  useEffect(() => () => resolveAnimRef.current?.cancel(), [])

  const hasChange = typeof change === 'number' && Number.isFinite(change)
  let sentiment: 'good' | 'bad' | 'neutral' = 'neutral'
  let signText = ''
  let accessibleChange = ''
  let ChangeIcon = ArrowRight

  if (hasChange) {
    const magnitude = formatPercent(change)
    if (change > 0) {
      const improved = better === 'up'
      sentiment = improved ? 'good' : 'bad'
      ChangeIcon = ArrowUp
      signText = `+${magnitude}%`
      accessibleChange = `up ${magnitude} percent, ${improved ? 'improved' : 'worsened'}`
    } else if (change < 0) {
      const improved = better === 'down'
      sentiment = improved ? 'good' : 'bad'
      ChangeIcon = ArrowDown
      signText = `\u2212${magnitude}%`
      accessibleChange = `down ${magnitude} percent, ${improved ? 'improved' : 'worsened'}`
    } else {
      sentiment = 'neutral'
      ChangeIcon = ArrowRight
      signText = '0%'
      accessibleChange = '0 percent, unchanged'
    }
  }

  const hasTrend = Boolean(trend && trend.some((v) => typeof v === 'number' && Number.isFinite(v)))

  const content = (
    <span className="ir-stat-card-body">
      <span className="ir-stat-card-head">
        <span className="ir-stat-card-label ir-cut">{label}</span>
        {icon && (
          <span className="ir-stat-card-icon" aria-hidden>
            {icon}
          </span>
        )}
      </span>{' '}
      <span className="ir-stat-card-main" data-trend={hasTrend || undefined}>
        <span className="ir-stat-card-metric">
          <span ref={valueRef} className="ir-stat-card-value">
            {typeof value === 'number' && !Number.isFinite(value) ? '—' : value}
            {unit && <span className="ir-stat-card-unit">{unit}</span>}
          </span>
          {(hasChange || period) && (
            <>
              {' '}
              <span className="ir-stat-card-meta">
                {hasChange && (
                  <span ref={changeRef} className="ir-stat-card-change" data-sentiment={sentiment}>
                    <ChangeIcon size={11} aria-hidden />
                    <span aria-hidden>{signText}</span>
                    <span className="ir-sr">{accessibleChange}</span>
                  </span>
                )}
                {hasChange && period ? ' ' : null}
                {period && <span className="ir-stat-card-period">{period}</span>}
              </span>
            </>
          )}
        </span>

        {hasTrend && trend && <TrendLine values={trend} />}
      </span>
    </span>
  )

  if (href) {
    return (
      <a href={href} className="iris ir-stat-card ir-stat-card-link" data-plain={plain || undefined} {...pressFeedback}>
        {content}
      </a>
    )
  }

  return (
    <div className="iris ir-stat-card" data-plain={plain || undefined} role="group" aria-label={label}>
      {content}
    </div>
  )
}
