import { memo, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clamp, holdSelection } from './shared'

export type UptimeStatus = 'operational' | 'degraded' | 'outage' | 'none'

export interface UptimeDay {
  date: string
  status: UptimeStatus
  note?: string
  uptime?: number
}

export interface UptimeBarProps {
  label: string
  days: readonly UptimeDay[]
  summary?: string
  locale?: string
  /** Words for the states, such as `{ operational: 'Crash-free' }`. */
  labels?: Partial<Record<UptimeStatus, string>>
  /** Word after the calculated percentage. */
  measure?: string
  /** Drop the frame and background, for content that already sits on a panel. */
  plain?: boolean
}

const MIN_BAR_WIDTH = 4
const BAR_GAP = 2

const STATUS_LABEL: Record<UptimeStatus, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  outage: 'Outage',
  none: 'No data',
}

const STATUS_SCORE: Record<Exclude<UptimeStatus, 'none'>, number> = {
  operational: 100,
  degraded: 50,
  outage: 0,
}

function parseUtcIso(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1 || year > 9999) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return date
}

function createDateFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
  }
}

function createNumberFormatter(locale: string) {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  } catch {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
  }
}

function calculateSummary(days: readonly UptimeDay[], numberFormat: Intl.NumberFormat, measure: string) {
  let sum = 0
  let count = 0
  for (const day of days) {
    if (day.status === 'none') continue
    const value =
      typeof day.uptime === 'number' && Number.isFinite(day.uptime)
        ? clamp(day.uptime, 0, 100)
        : (STATUS_SCORE[day.status] ?? 0)
    sum += value
    count++
  }
  if (count === 0) return 'No data'
  const raw = sum / count
  const safe = raw < 100 && raw > 99.99 ? 99.99 : raw
  return `${numberFormat.format(safe)}% ${measure}`
}

const UptimeSlot = memo(function UptimeSlot({
  status,
  active,
}: {
  status: UptimeStatus
  active: boolean
}) {
  return (
    <span
      className="ir-uptime-bar-slot"
      data-status={status}
      data-active={active || undefined}
      aria-hidden
    >
      <i className="ir-uptime-bar-fill" />
    </span>
  )
})

const DayReading = memo(function DayReading({
  day,
  words,
  date,
  percent,
  hidden,
}: {
  day: UptimeDay
  words: Record<UptimeStatus, string>
  date: (iso: string) => string
  percent: (value: number) => string
  hidden?: boolean
}) {
  return (
    <div className="ir-uptime-bar-reading" data-hidden={hidden}>
      <div className="ir-uptime-bar-readout-row">
        <span className="ir-uptime-bar-date">{date(day.date)}</span>
        <span className="ir-uptime-bar-status" data-status={day.status}>
          {day.status !== 'none' && (
            <span className="ir-uptime-bar-swatch" data-status={day.status}>
              <i />
            </span>
          )}
          <span>{words[day.status]}</span>
        </span>
        {typeof day.uptime === 'number' && Number.isFinite(day.uptime) && (
          <span className="ir-uptime-bar-uptime">{percent(clamp(day.uptime, 0, 100))}%</span>
        )}
      </div>
      {day.note && <p className="ir-uptime-bar-note">{day.note}</p>}
    </div>
  )
})

export function UptimeBar({
  label,
  days,
  summary,
  locale = 'en-US',
  labels,
  measure = 'uptime',
  plain,
}: UptimeBarProps) {
  const words = useMemo<Record<UptimeStatus, string>>(
    () => ({
      operational: labels?.operational ?? STATUS_LABEL.operational,
      degraded: labels?.degraded ?? STATUS_LABEL.degraded,
      outage: labels?.outage ?? STATUS_LABEL.outage,
      none: labels?.none ?? STATUS_LABEL.none,
    }),
    [labels?.operational, labels?.degraded, labels?.outage, labels?.none]
  )
  const altId = useId()
  const rootRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const trackRectRef = useRef<DOMRect | null>(null)
  const rtlRef = useRef<boolean | null>(null)
  const draggingRef = useRef(false)
  const pointerFocusRef = useRef(false)

  const [trackWidth, setTrackWidth] = useState<number | null>(null)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)

  const formatters = useMemo(() => {
    const short = createDateFormatter(locale, { month: 'short', day: 'numeric' })
    const full = createDateFormatter(locale, { month: 'short', day: 'numeric', year: 'numeric' })
    const number = createNumberFormatter(locale)
    const formatShortDate = (iso: string) => {
      const parsed = parseUtcIso(iso)
      return parsed ? short.format(parsed) : iso
    }
    const formatFullDate = (iso: string) => {
      const parsed = parseUtcIso(iso)
      return parsed ? full.format(parsed) : iso
    }
    const formatPercent = (value: number) => number.format(value)
    return { short, full, number, formatShortDate, formatFullDate, formatPercent }
  }, [locale])

  useEffect(() => {
    const node = trackRef.current
    if (!node) return
    if (typeof ResizeObserver === 'undefined') {
      const width = Math.floor(node.getBoundingClientRect().width)
      if (width > 0) setTrackWidth((prev) => (prev === width ? prev : width))
      return
    }
    const observer = new ResizeObserver((entries) => {
      trackRectRef.current = null
      rtlRef.current = null
      const width = Math.floor(entries[0]?.contentRect.width ?? 0)
      if (width > 0) setTrackWidth((prev) => (prev === width ? prev : width))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [days.length])

  useEffect(() => {
    if (!pinned) return
    function handleOutside(event: globalThis.PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setPinned(false)
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    return () => document.removeEventListener('pointerdown', handleOutside)
  }, [pinned])

  const visibleDays = useMemo(() => {
    const maxBars =
      trackWidth !== null
        ? Math.max(1, Math.floor((trackWidth + BAR_GAP) / (MIN_BAR_WIDTH + BAR_GAP)))
        : days.length
    const visibleCount = Math.min(days.length, maxBars)
    return visibleCount < days.length ? days.slice(days.length - visibleCount) : days
  }, [days, trackWidth])

  const last = visibleDays.length - 1

  const resolvedSelectedIndex = useMemo(() => {
    if (last < 0) return 0
    if (selectedDate !== null) {
      const found = visibleDays.findIndex((day) => day.date === selectedDate)
      if (found >= 0) return found
    }
    return last
  }, [visibleDays, selectedDate, last])

  const activeIndex = hoverIndex !== null ? clamp(hoverIndex, 0, Math.max(0, last)) : resolvedSelectedIndex
  const activeDay = visibleDays[activeIndex]
  const inspecting = visibleDays.length > 0 && (hoverIndex !== null || focused || pinned)

  const resolvedSummary = useMemo(
    () => summary ?? calculateSummary(days, formatters.number, measure),
    [summary, days, formatters.number, measure]
  )

  const tallest = useMemo(
    () =>
      visibleDays.reduce<UptimeDay | undefined>(
        (best, day) => ((day.note?.length ?? 0) > (best?.note?.length ?? 0) ? day : best),
        visibleDays[0]
      ),
    [visibleDays]
  )

  const footDates = useMemo(() => {
    if (!visibleDays.length) return { start: '', end: '' }
    return {
      start: formatters.formatShortDate(visibleDays[0].date),
      end: visibleDays.length > 1 ? formatters.formatShortDate(visibleDays[visibleDays.length - 1].date) : '',
    }
  }, [visibleDays, formatters])

  function describeDay(day?: UptimeDay) {
    if (!day) return 'No data'
    const parts = [formatters.formatFullDate(day.date), words[day.status]]
    if (typeof day.uptime === 'number' && Number.isFinite(day.uptime)) {
      parts.push(`${formatters.formatPercent(clamp(day.uptime, 0, 100))}%`)
    }
    if (day.note) parts.push(day.note)
    return parts.join(', ')
  }

  const incidentDescriptions = useMemo(() => {
    const out: { key: string; text: string }[] = []
    for (let i = 0; i < days.length; i++) {
      const day = days[i]
      if (day.status !== 'degraded' && day.status !== 'outage') continue
      const parts = [formatters.formatFullDate(day.date), words[day.status]]
      if (typeof day.uptime === 'number' && Number.isFinite(day.uptime)) {
        parts.push(`${formatters.formatPercent(clamp(day.uptime, 0, 100))}%`)
      }
      if (day.note) parts.push(day.note)
      out.push({ key: day.date + '-' + i, text: parts.join(', ') })
    }
    return out
  }, [days, formatters, words])

  function indexFromEvent(event: PointerEvent<HTMLDivElement>, refreshRect = false) {
    if (last <= 0) return 0
    const rect =
      refreshRect || !trackRectRef.current
        ? (trackRectRef.current = event.currentTarget.getBoundingClientRect())
        : trackRectRef.current
    if (refreshRect || rtlRef.current === null) {
      rtlRef.current = event.currentTarget.matches(':dir(rtl)')
    }
    const raw = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 0.999999)
    const ratio = rtlRef.current ? 1 - raw : raw
    return clamp(Math.floor(ratio * visibleDays.length), 0, last)
  }

  function selectIndex(index: number) {
    const day = visibleDays[index]
    if (day && day.date !== selectedDate) setSelectedDate(day.date)
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!visibleDays.length || !event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    holdSelection(event.currentTarget)
    draggingRef.current = true
    pointerFocusRef.current = true
    setFocused(false)
    const next = indexFromEvent(event, true)
    selectIndex(next)
    setPinned(true)
    if (event.pointerType === 'mouse') setHoverIndex(next)
    else setHoverIndex(null)
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!visibleDays.length || !event.isPrimary) return
    const next = indexFromEvent(event)
    if (draggingRef.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
      selectIndex(next)
      if (event.pointerType === 'mouse' && next !== hoverIndex) setHoverIndex(next)
    } else if (event.pointerType === 'mouse' && !event.buttons) {
      if (next !== hoverIndex) setHoverIndex(next)
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return
    draggingRef.current = false
    pointerFocusRef.current = false
    trackRectRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLDivElement>) {
    draggingRef.current = false
    pointerFocusRef.current = false
    trackRectRef.current = null
    setHoverIndex(null)
    setPinned(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    trackRectRef.current = null
    rtlRef.current = null
    if (draggingRef.current) return
    if (event.pointerType === 'mouse') setHoverIndex(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!visibleDays.length || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') {
      if (inspecting) {
        event.preventDefault()
        setHoverIndex(null)
        setPinned(false)
        setFocused(false)
      }
      return
    }
    const dir = event.currentTarget.matches(':dir(rtl)') ? -1 : 1
    let next: number | null = null
    if (event.key === 'ArrowLeft') next = clamp(resolvedSelectedIndex - dir, 0, last)
    else if (event.key === 'ArrowRight') next = clamp(resolvedSelectedIndex + dir, 0, last)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    setHoverIndex(null)
    setFocused(true)
    selectIndex(next)
  }

  const countCaption =
    visibleDays.length < days.length
      ? `${visibleDays.length} of ${days.length} days`
      : `${days.length} ${days.length === 1 ? 'day' : 'days'}`

  return (
    <figure ref={rootRef} className="iris ir-uptime-bar" data-plain={plain || undefined} aria-label={label}>
      <div className="ir-uptime-bar-head">
        <span className="ir-uptime-bar-title ir-cut">{label}</span>
        <span className="ir-uptime-bar-summary">{resolvedSummary}</span>
      </div>

      {visibleDays.length > 0 ? (
        <>
          <div
            ref={trackRef}
            className="ir-uptime-bar-track"
            role="slider"
            tabIndex={0}
            aria-label={`${label} daily status`}
            aria-describedby={altId}
            aria-valuemin={1}
            aria-valuemax={visibleDays.length}
            aria-valuenow={activeIndex + 1}
            aria-valuetext={describeDay(activeDay)}
            data-inspecting={inspecting || undefined}
            style={{ gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))` }}
            onPointerEnter={(e) => {
              trackRectRef.current = e.currentTarget.getBoundingClientRect()
              rtlRef.current = e.currentTarget.matches(':dir(rtl)')
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={() => {
              draggingRef.current = false
              pointerFocusRef.current = false
              trackRectRef.current = null
            }}
            onPointerLeave={handlePointerLeave}
            onFocus={() => {
              setHoverIndex(null)
              if (pointerFocusRef.current) {
                pointerFocusRef.current = false
                return
              }
              setFocused(true)
            }}
            onBlur={() => {
              pointerFocusRef.current = false
              setFocused(false)
              setPinned(false)
            }}
            onKeyDown={handleKeyDown}
          >
            {visibleDays.map((day, i) => (
              <UptimeSlot
                key={day.date + '-' + i}
                status={day.status}
                active={inspecting && i === activeIndex}
              />
            ))}
          </div>

          <div className="ir-uptime-bar-readout" aria-hidden>
            {/* A reading takes the place of the dates and the legend. The tallest one
                holds the space, so a long note never resizes the bar under the pointer. */}
            {tallest && (
              <DayReading
                day={tallest}
                words={words}
                date={formatters.formatFullDate}
                percent={formatters.formatPercent}
                hidden
              />
            )}
            <div className="ir-uptime-bar-foot" data-hidden={inspecting || undefined}>
              <div className="ir-uptime-bar-caption">
                <span>{footDates.start}</span>
                <span className="ir-uptime-bar-caption-count">{countCaption}</span>
                <span className="ir-uptime-bar-caption-end">{footDates.end}</span>
              </div>
              <div className="ir-uptime-bar-legend">
                {(['operational', 'degraded', 'outage'] as const).map((status) => (
                  <span key={status} className="ir-uptime-bar-legend-item">
                    <span className="ir-uptime-bar-swatch" data-status={status}>
                      <i />
                    </span>
                    <span>{words[status]}</span>
                  </span>
                ))}
              </div>
            </div>
            {inspecting && activeDay && (
              <DayReading
                day={activeDay}
                words={words}
                date={formatters.formatFullDate}
                percent={formatters.formatPercent}
              />
            )}
          </div>
        </>
      ) : (
        <div className="ir-uptime-bar-empty">No history available</div>
      )}

      <div id={altId} className="ir-sr">
        <p>
          {label}: {resolvedSummary}. Showing {visibleDays.length} of {days.length}{' '}
          {days.length === 1 ? 'day' : 'days'}.{' '}
          {incidentDescriptions.length === 0
            ? 'No incidents recorded.'
            : `${incidentDescriptions.length} ${incidentDescriptions.length === 1 ? 'incident' : 'incidents'} recorded.`}
        </p>
        {incidentDescriptions.length > 0 && (
          <ul>
            {incidentDescriptions.map((incident) => (
              <li key={incident.key}>{incident.text}</li>
            ))}
          </ul>
        )}
      </div>
    </figure>
  )
}
