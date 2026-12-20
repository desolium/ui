import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import CalendarRange from 'lucide-react/icons/calendar-range'
import {
  CalendarHead,
  CalendarPeriods,
  clampDate,
  formatDay,
  isReduced,
  makeDate,
  monthOf,
  pageOf,
  parseDay,
  shift,
  shiftMonth,
  slideResolve,
  stamp,
  weekdayHeaders,
  type CalendarView,
} from './calendar'
import { ActionKey, useValue, type ValueProps } from './shared'
import { Popover } from './overlays'
import { pressFeedback } from './press'
import { respond } from './respond'

const FALLBACK_ISO = '2026-10-01'
const EASE = 'cubic-bezier(.2,.76,.2,1)'
function orderKeys(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a]
}

function formatRange(start: Date | null, end: Date | null, locale: string, placeholder: string) {
  if (!start && !end) return placeholder
  if (start && !end) {
    return formatDay(start, locale) + ' – …'
  }
  if (!start && end) {
    return '… – ' + formatDay(end, locale)
  }
  const [a, b] = stamp(start!) <= stamp(end!) ? [start!, end!] : [end!, start!]
  if (stamp(a) === stamp(b)) {
    return formatDay(a, locale)
  }
  if (a.getFullYear() === b.getFullYear()) {
    return a.toLocaleDateString(locale, { month: 'short', day: 'numeric' }) + ' – ' + formatDay(b, locale)
  }
  return formatDay(a, locale) + ' – ' + formatDay(b, locale)
}

export interface DateRange {
  start: string
  end: string
}

export interface DateRangePreset {
  label: string
  start: string
  end: string
}

export interface DateRangePickerProps extends ValueProps<DateRange> {
  label: string
  min?: string
  max?: string
  placeholder?: string
  presets?: readonly DateRangePreset[]
  disabled?: boolean
  locale?: string
  name?: string
}

export function DateRangePicker({
  label,
  min,
  max,
  placeholder = 'Choose dates',
  presets,
  disabled,
  locale = 'en-US',
  name,
  ...props
}: DateRangePickerProps) {
  const [range, setRange] = useValue<DateRange>(props, { start: '', end: '' })
  const rawMin = parseDay(min)
  const rawMax = parseDay(max)
  const validBounds = !rawMin || !rawMax || stamp(rawMin) <= stamp(rawMax)
  const minDate = validBounds ? rawMin : null
  const maxDate = validBounds ? rawMax : null
  const minKey = minDate ? stamp(minDate) : null
  const maxKey = maxDate ? stamp(maxDate) : null

  const startDate = parseDay(range.start)
  const endDate = parseDay(range.end)
  const committed: [string, string] | null =
    startDate && endDate ? orderKeys(stamp(startDate), stamp(endDate)) : null

  const [open, setOpen] = useState(false)
  const [view, setView] = useState<CalendarView>('days')
  const [cursor, setCursor] = useState<Date>(() => startDate ?? parseDay(FALLBACK_ISO)!)
  const [draftStart, setDraftStart] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [today, setToday] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [limitNote, setLimitNote] = useState('')
  const [sweepTick, setSweepTick] = useState(0)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLSpanElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<'min' | 'max' | null>(null)
  const closeTimerRef = useRef(0)
  const pendingSweepRef = useRef<[string, string] | null>(null)
  const prevPageRef = useRef({ page: pageOf(cursor, view), view, open: false })

  const shouldFocusDay = useRef(false)
  const focusActiveDay = useCallback((el: HTMLButtonElement | null) => {
    if (el && shouldFocusDay.current) {
      shouldFocusDay.current = false
      el.focus({ preventScroll: true })
    }
  }, [])

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = 0
    }
  }

  useEffect(() => {
    setToday(stamp(new Date()))
    return clearCloseTimer
  }, [])

  useEffect(() => {
    if (disabled && open) {
      clearCloseTimer()
      shouldFocusDay.current = false
      pendingSweepRef.current = null
      setDraftStart(null)
      setHovered(null)
      setOpen(false)
    }
  }, [disabled, open])

  const currentMonth = monthOf(cursor)
  const page = pageOf(cursor, view)

  useLayoutEffect(() => {
    const prev = prevPageRef.current
    if (open && prev.open && prev.view === view && page !== prev.page) {
      const grid = gridRef.current
      const dir = (page > prev.page ? 1 : -1) * (grid?.matches(':dir(rtl)') ? -1 : 1)
      slideResolve(grid, dir * 10)
      slideResolve(titleRef.current, dir * 6)
    }
    prevPageRef.current = { page, view, open }
  }, [open, page, view])

  useLayoutEffect(() => {
    const span = pendingSweepRef.current
    if (!span || !open) return
    pendingSweepRef.current = null
    const grid = gridRef.current
    if (!grid || isReduced(grid)) return
    const [a, b] = span
    const days = Array.from(grid.querySelectorAll<HTMLButtonElement>('[data-day]')).filter((el) => {
      const k = el.dataset.day
      return Boolean(k && k >= a && k <= b)
    })
    const count = days.length
    days.forEach((el, idx) => {
      const delay = count > 1 ? Math.round((idx / (count - 1)) * 120) : 0
      const isEdge = el.hasAttribute('data-edge')
      el.animate(
        isEdge
          ? [
              {},
              {
                boxShadow:
                  '0 0 0 3px rgb(var(--iris-mono-rgb) / .14), 0 0 24px 4px rgb(var(--iris-mono-rgb) / .28)',
                offset: 0.35,
              },
              {},
            ]
          : [
              {},
              {
                backgroundColor: 'var(--iris-rim)',
                boxShadow: '0 0 18px 2px rgb(var(--iris-mono-rgb) / .22)',
                offset: 0.35,
              },
              {},
            ],
        { duration: 180, delay, easing: EASE }
      )
    })
  }, [sweepTick, open])

  const cursorKey = stamp(cursor)

  function isBlocked(date: Date) {
    const year = date.getFullYear()
    if (year < 1 || year > 9999) return true
    const key = stamp(date)
    if (minKey && key < minKey) return true
    if (maxKey && key > maxKey) return true
    return false
  }

  function limitMessage(side: 'min' | 'max') {
    if (side === 'min') {
      return minDate ? 'Earliest date is ' + formatDay(minDate, locale) : 'No earlier dates available'
    }
    return maxDate ? 'Latest date is ' + formatDay(maxDate, locale) : 'No later dates available'
  }

  function clearLimit() {
    if (wallRef.current !== null) wallRef.current = null
    if (limitNote) setLimitNote('')
  }

  function refuseLimit(side: 'min' | 'max', target: Element | null, isRepeat: boolean) {
    if (isRepeat && wallRef.current === side) return
    const message = limitMessage(side)
    respond(target, 'refuse')
    setLimitNote(message)
    if (wallRef.current !== side) {
      wallRef.current = side
      setAnnouncement(message)
    }
  }

  function move(to: Date, focusGrid: boolean, isRepeat = false, paged = false) {
    clearCloseTimer()
    const tooEarly = to.getFullYear() < 1 || Boolean(minKey && stamp(to) < minKey)
    const tooLate = to.getFullYear() > 9999 || Boolean(maxKey && stamp(to) > maxKey)
    const next =
      to.getFullYear() < 1
        ? (minDate ?? cursor)
        : to.getFullYear() > 9999
          ? (maxDate ?? cursor)
          : clampDate(to, minDate, maxDate)
    const nextKey = stamp(next)
    const stayedAtLimit = nextKey === cursorKey && (tooEarly || tooLate)
    const blockedPage = paged && monthOf(next) === currentMonth && (tooEarly || tooLate)

    if (stayedAtLimit) {
      refuseLimit(tooEarly ? 'min' : 'max', paged ? headRef.current : panelRef.current, isRepeat)
      return
    }
    const sameCell =
      (view === 'months' && next.getMonth() === cursor.getMonth()) ||
      (view === 'years' && next.getFullYear() === cursor.getFullYear())
    if (focusGrid && nextKey !== cursorKey && !sameCell) shouldFocusDay.current = true
    setCursor(next)
    if (blockedPage) {
      refuseLimit(tooEarly ? 'min' : 'max', headRef.current, isRepeat)
    } else {
      clearLimit()
      setAnnouncement('')
    }
  }

  function commitRange(a: string, b: string) {
    clearCloseTimer()
    clearLimit()
    const [orderedStart, orderedEnd] = orderKeys(a, b)
    if (!committed || committed[0] !== orderedStart || committed[1] !== orderedEnd) {
      setRange({ start: orderedStart, end: orderedEnd })
    }
    const text = formatRange(parseDay(orderedStart), parseDay(orderedEnd), locale, placeholder)
    setAnnouncement(label + ': ' + text)
    setDraftStart(null)
    setHovered(null)
    if (isReduced(panelRef.current)) {
      setOpen(false)
      return
    }
    pendingSweepRef.current = [orderedStart, orderedEnd]
    setSweepTick((tick) => tick + 1)
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = 0
      setOpen(false)
      respond(triggerRef.current, 'glow')
    }, 280)
  }

  function pickDay(key: string, date: Date, target: Element | null) {
    clearCloseTimer()
    if (isBlocked(date)) {
      const side = date.getFullYear() < 1 || (minKey && key < minKey) ? 'min' : 'max'
      refuseLimit(side, target, false)
      return
    }
    clearLimit()
    if (draftStart === null) {
      setDraftStart(key)
      setHovered(null)
      setCursor(date)
      setAnnouncement('Start date ' + formatDay(date, locale) + '. Choose an end date.')
      return
    }
    commitRange(draftStart, key)
  }

  const firstOfMonth = makeDate(cursor.getFullYear(), cursor.getMonth(), 1)
  const gridStart = shift(firstOfMonth, -((firstOfMonth.getDay() + 6) % 7))
  const title = cursor.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  const headers = weekdayHeaders(locale)

  const previewing = draftStart !== null
  const activeSpan: [string, string] | null = previewing
    ? orderKeys(draftStart, hovered ?? cursorKey)
    : committed

  const triggerText = formatRange(startDate, endDate, locale, placeholder)
  const hasValue = Boolean(startDate || endDate)
  const statusRange = activeSpan
    ? formatRange(parseDay(activeSpan[0]), parseDay(activeSpan[1]), locale, placeholder)
    : placeholder

  function turnTo(next: CalendarView) {
    clearCloseTimer()
    clearLimit()
    setHovered(null)
    shouldFocusDay.current = true
    setView(next)
  }

  function pickPeriod(to: Date) {
    setCursor(clampDate(to, minDate, maxDate))
    turnTo(view === 'years' ? 'months' : 'days')
  }

  const pageProps = {
    view,
    cursor,
    locale,
    minKey,
    maxKey,
    onRefuse: (side: 'min' | 'max', target: Element | null) => refuseLimit(side, target, false),
  }

  return (
    <div className="iris ir-date-range-picker" data-disabled={disabled || undefined}>
      {name && (
        <input
          type="hidden"
          name={name}
          disabled={disabled}
          value={committed ? committed[0] + '/' + committed[1] : ''}
        />
      )}
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          if (disabled && nextOpen) return
          clearCloseTimer()
          clearLimit()
          if (nextOpen) {
            const now = new Date()
            const initial = startDate ?? parseDay(today) ?? makeDate(now.getFullYear(), now.getMonth(), now.getDate())
            shouldFocusDay.current = true
            setView('days')
            setCursor(clampDate(initial, minDate, maxDate))
          } else {
            shouldFocusDay.current = false
            pendingSweepRef.current = null
            setDraftStart(null)
            setHovered(null)
          }
          setOpen(nextOpen)
        }}
        label={label}
        trigger={
          <button
            ref={triggerRef}
            type="button"
            className="iris ir-input ir-select ir-date-range-picker-trigger"
            data-disabled={disabled || undefined}
            {...pressFeedback}
            disabled={disabled}
          >
            <span className="ir-label">
              <CalendarRange size={16} aria-hidden />
              <span className="ir-cut">{label}</span>
            </span>
            <span className="ir-value" data-placeholder={!hasValue || undefined}>
              {triggerText}
            </span>
          </button>
        }
      >
        <div ref={panelRef} className="ir-date-range-picker-panel">
          <CalendarHead
            {...pageProps}
            className="ir-date-range-picker-head"
            headRef={headRef}
            titleRef={titleRef}
            onStep={(months) => move(shiftMonth(cursor, months), false, false, true)}
            onView={turnTo}
          />
          {view !== 'days' && (
            <CalendarPeriods
              {...pageProps}
              view={view}
              selected={previewing ? [draftStart] : (committed ?? [])}
              today={today}
              gridRef={gridRef}
              activeRef={focusActiveDay}
              onMove={(to, repeat) => move(to, true, repeat, true)}
              onPick={pickPeriod}
            />
          )}
          {view === 'days' && (
            <div
              className="ir-date-range-picker-days"
              role="group"
              aria-label={title}
              onPointerLeave={() => {
                if (previewing) setHovered(null)
              }}
            >
              {headers.map((d, i) => (
                <span key={i} aria-hidden>
                  {d}
                </span>
              ))}
              <div ref={gridRef} className="ir-date-range-picker-grid">
                {Array.from({ length: 42 }, (_, i) => {
                  const date = shift(gridStart, i)
                  const key = stamp(date)
                  const col = i % 7
                  const blocked = isBlocked(date)
                  const isCursor = key === cursorKey
                  let edge: 'start' | 'end' | 'single' | undefined
                  let inRange = false
                  if (activeSpan) {
                    const [a, b] = activeSpan
                    if (a === b && key === a) edge = 'single'
                    else if (key === a) edge = 'start'
                    else if (key === b) edge = 'end'
                    else if (key > a && key < b) inRange = true
                  }
                  const selected = edge !== undefined || inRange
                  return (
                    <ActionKey
                      key={key}
                      ref={isCursor && open ? focusActiveDay : undefined}
                      className="ir-date-range-picker-day"
                      tabIndex={isCursor ? 0 : -1}
                      aria-disabled={blocked || undefined}
                      aria-label={date.toLocaleDateString(locale, { dateStyle: 'full' })}
                      aria-pressed={selected}
                      data-day={key}
                      data-col={col}
                      data-outside={date.getMonth() !== cursor.getMonth() || undefined}
                      data-today={today && key === today ? 'true' : undefined}
                      data-edge={edge}
                      data-in-range={inRange || undefined}
                      data-preview={previewing && selected ? 'true' : undefined}
                      onPointerEnter={() => {
                        if (previewing && !blocked) setHovered(key)
                      }}
                      onClick={(e) => pickDay(key, date, e.currentTarget)}
                      onKeyDown={(e) => {
                        if (e.altKey || e.ctrlKey || e.metaKey) return
                        const rtl = e.currentTarget.matches(':dir(rtl)')
                        const delta: Record<string, number> = {
                          ArrowLeft: rtl ? 1 : -1,
                          ArrowRight: rtl ? -1 : 1,
                          ArrowUp: -7,
                          ArrowDown: 7,
                          Home: -col,
                          End: 6 - col,
                        }
                        if (!e.shiftKey && e.key in delta) {
                          e.preventDefault()
                          setHovered(null)
                          move(shift(date, delta[e.key]), true, e.repeat, false)
                        } else if (e.key === 'PageDown' || e.key === 'PageUp') {
                          e.preventDefault()
                          setHovered(null)
                          const step = (e.key === 'PageDown' ? 1 : -1) * (e.shiftKey ? 12 : 1)
                          move(shiftMonth(date, step), true, e.repeat, true)
                        }
                      }}
                    >
                      {date.getDate()}
                    </ActionKey>
                  )
                })}
              </div>
            </div>
          )}
          <div className="ir-date-range-picker-status" data-limit={limitNote ? 'true' : undefined}>
            {limitNote ? (
              <span className="ir-date-range-picker-limit">{limitNote}</span>
            ) : (
              <>
                <span>{previewing ? 'End date' : 'Selected'}</span>
                <span className="ir-value">{statusRange}</span>
              </>
            )}
          </div>
          {presets && presets.length > 0 && (
            <div className="ir-date-range-picker-presets" role="group" aria-label="Range presets">
              {presets.map((preset) => {
                const pStart = parseDay(preset.start)
                const pEnd = parseDay(preset.end)
                const ordered = pStart && pEnd ? orderKeys(stamp(pStart), stamp(pEnd)) : null
                const tooEarly = Boolean(ordered && minKey && ordered[0] < minKey)
                const tooLate = Boolean(ordered && maxKey && ordered[1] > maxKey)
                const presetDisabled = !ordered || tooEarly || tooLate
                const active = Boolean(
                  !previewing &&
                  committed &&
                  ordered &&
                  committed[0] === ordered[0] &&
                  committed[1] === ordered[1]
                )
                return (
                  <ActionKey
                    key={preset.label + preset.start + preset.end}
                    className="ir-date-range-picker-preset"
                    aria-disabled={presetDisabled || undefined}
                    aria-pressed={active}
                    onClick={(e) => {
                      if (!ordered) {
                        respond(e.currentTarget, 'refuse')
                        return
                      }
                      if (presetDisabled) {
                        refuseLimit(tooEarly ? 'min' : 'max', e.currentTarget, false)
                        return
                      }
                      const target = parseDay(ordered[0])
                      if (target) setCursor(target)
                      setView('days')
                      commitRange(ordered[0], ordered[1])
                    }}
                  >
                    {preset.label}
                  </ActionKey>
                )
              })}
            </div>
          )}
        </div>
      </Popover>
    </div>
  )
}
