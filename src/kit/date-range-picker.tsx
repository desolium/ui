import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefCallback,
  type RefObject,
} from 'react'
import CalendarRange from 'lucide-react/icons/calendar-range'
import {
  CalendarHead,
  CalendarPeriods,
  clampDate,
  makeDate,
  monthOf,
  pageOf,
  parseDay,
  shift,
  shiftMonth,
  slideResolve,
  stamp,
  type CalendarView,
} from './calendar'
import { ActionKey, useValue, type ValueProps } from './shared'
import { Popover } from './overlays'
import { pressFeedback } from './press'
import { respond } from './respond'

const FALLBACK_ISO = '2026-10-01'

interface RangeLocaleCache {
  full: Intl.DateTimeFormat
  monthYear: Intl.DateTimeFormat
  shortDay: Intl.DateTimeFormat
  monthDay: Intl.DateTimeFormat
  weekdays: string[]
}

const rangeLocaleCache = new Map<string, RangeLocaleCache>()
function getRangeLocale(locale: string): RangeLocaleCache {
  let cached = rangeLocaleCache.get(locale)
  if (!cached) {
    const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
    cached = {
      full: new Intl.DateTimeFormat(locale, { dateStyle: 'full' }),
      monthYear: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
      shortDay: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }),
      monthDay: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }),
      weekdays: Array.from({ length: 7 }, (_, i) => weekdayFmt.format(makeDate(2024, 0, 1 + i))),
    }
    rangeLocaleCache.set(locale, cached)
  }
  return cached
}

function orderKeys(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a]
}

function formatRange(start: Date | null, end: Date | null, fmt: RangeLocaleCache, placeholder: string) {
  if (!start && !end) return placeholder
  if (start && !end) {
    return fmt.shortDay.format(start) + ' – …'
  }
  if (!start && end) {
    return '… – ' + fmt.shortDay.format(end)
  }
  const [a, b] = stamp(start!) <= stamp(end!) ? [start!, end!] : [end!, start!]
  if (stamp(a) === stamp(b)) {
    return fmt.shortDay.format(a)
  }
  if (a.getFullYear() === b.getFullYear()) {
    return fmt.monthDay.format(a) + ' – ' + fmt.shortDay.format(b)
  }
  return fmt.shortDay.format(a) + ' – ' + fmt.shortDay.format(b)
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

interface RangeDayData {
  date: Date
  key: string
  dayNumber: number
  col: number
  outside: boolean
  blocked: boolean
  fullLabel: string
}

const RangeDayCell = memo(function RangeDayCell({
  cell,
  isCursor,
  isToday,
  edge,
  inRange,
  preview,
  activeRef,
  onHover,
  onPick,
  onNavigate,
}: {
  cell: RangeDayData
  isCursor: boolean
  isToday: boolean
  edge?: 'start' | 'end' | 'single'
  inRange: boolean
  preview: boolean
  activeRef?: RefCallback<HTMLButtonElement>
  onHover: (key: string, blocked: boolean) => void
  onPick: (cell: RangeDayData, target: HTMLButtonElement) => void
  onNavigate: (cell: RangeDayData, event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const selected = edge !== undefined || inRange
  const handleEnter = useCallback(() => onHover(cell.key, cell.blocked), [cell.blocked, cell.key, onHover])
  const handleClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => onPick(cell, e.currentTarget),
    [cell, onPick]
  )
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => onNavigate(cell, e),
    [cell, onNavigate]
  )

  return (
    <ActionKey
      ref={isCursor ? activeRef : undefined}
      className="ir-date-range-picker-day"
      tabIndex={isCursor ? 0 : -1}
      aria-disabled={cell.blocked || undefined}
      aria-label={cell.fullLabel}
      aria-pressed={selected}
      data-day={cell.key}
      data-col={cell.col}
      data-outside={cell.outside || undefined}
      data-today={isToday ? 'true' : undefined}
      data-edge={edge}
      data-in-range={inRange || undefined}
      data-preview={preview && selected ? 'true' : undefined}
      onPointerEnter={handleEnter}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {cell.dayNumber}
    </ActionKey>
  )
})

function DateRangePanel({
  locale,
  placeholder,
  open,
  view,
  cursor,
  draftStart,
  hovered,
  committed,
  today,
  minKey,
  maxKey,
  limitNote,
  presets,
  panelRef,
  headRef,
  titleRef,
  gridRef,
  focusActiveDay,
  onSetHovered,
  onMove,
  onTurnTo,
  onPickPeriod,
  onPickDay,
  onPickPreset,
  onRefuse,
}: {
  locale: string
  placeholder: string
  open: boolean
  view: CalendarView
  cursor: Date
  draftStart: string | null
  hovered: string | null
  committed: [string, string] | null
  today: string
  minKey: string | null
  maxKey: string | null
  limitNote: string
  presets?: readonly DateRangePreset[]
  panelRef: RefObject<HTMLDivElement | null>
  headRef: RefObject<HTMLDivElement | null>
  titleRef: RefObject<HTMLSpanElement | null>
  gridRef: RefObject<HTMLDivElement | null>
  focusActiveDay: RefCallback<HTMLButtonElement>
  onSetHovered: (key: string | null) => void
  onMove: (to: Date, focusGrid: boolean, isRepeat?: boolean, paged?: boolean) => void
  onTurnTo: (next: CalendarView) => void
  onPickPeriod: (to: Date) => void
  onPickDay: (cell: RangeDayData, target: HTMLButtonElement) => void
  onPickPreset: (
    ordered: [string, string] | null,
    tooEarly: boolean,
    tooLate: boolean,
    target: HTMLButtonElement
  ) => void
  onRefuse: (side: 'min' | 'max', target: Element | null) => void
}) {
  const cursorYear = cursor.getFullYear()
  const cursorMonth = cursor.getMonth()
  const cursorKey = stamp(cursor)
  const fmt = getRangeLocale(locale)
  const title = fmt.monthYear.format(cursor)
  const previewing = draftStart !== null
  const activeSpan: [string, string] | null = previewing
    ? orderKeys(draftStart, hovered ?? cursorKey)
    : committed

  const statusRange = useMemo(
    () =>
      activeSpan
        ? formatRange(parseDay(activeSpan[0]), parseDay(activeSpan[1]), fmt, placeholder)
        : placeholder,
    [activeSpan?.[0], activeSpan?.[1], fmt, placeholder]
  )

  const days = useMemo<RangeDayData[]>(() => {
    const firstOfMonth = makeDate(cursorYear, cursorMonth, 1)
    const gridStart = shift(firstOfMonth, -((firstOfMonth.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => {
      const date = shift(gridStart, i)
      const key = stamp(date)
      const year = date.getFullYear()
      const blocked =
        year < 1 || year > 9999 || Boolean(minKey && key < minKey) || Boolean(maxKey && key > maxKey)
      return {
        date,
        key,
        dayNumber: date.getDate(),
        col: i % 7,
        outside: date.getMonth() !== cursorMonth,
        blocked,
        fullLabel: fmt.full.format(date),
      }
    })
  }, [cursorYear, cursorMonth, fmt, minKey, maxKey])

  const parsedPresets = useMemo(() => {
    if (!presets || presets.length === 0) return null
    return presets.map((preset) => {
      const pStart = parseDay(preset.start)
      const pEnd = parseDay(preset.end)
      const ordered = pStart && pEnd ? orderKeys(stamp(pStart), stamp(pEnd)) : null
      const tooEarly = Boolean(ordered && minKey && ordered[0] < minKey)
      const tooLate = Boolean(ordered && maxKey && ordered[1] > maxKey)
      return {
        key: preset.label + preset.start + preset.end,
        label: preset.label,
        ordered,
        tooEarly,
        tooLate,
        disabled: !ordered || tooEarly || tooLate,
      }
    })
  }, [presets, minKey, maxKey])

  const previewingRef = useRef(previewing)
  previewingRef.current = previewing
  const moveRef = useRef(onMove)
  moveRef.current = onMove

  const handleHover = useCallback(
    (key: string, blocked: boolean) => {
      if (previewingRef.current && !blocked) onSetHovered(key)
    },
    [onSetHovered]
  )

  const handleNavigate = useCallback(
    (cell: RangeDayData, e: KeyboardEvent<HTMLButtonElement>) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const rtl = e.currentTarget.matches(':dir(rtl)')
      const delta: Record<string, number> = {
        ArrowLeft: rtl ? 1 : -1,
        ArrowRight: rtl ? -1 : 1,
        ArrowUp: -7,
        ArrowDown: 7,
        Home: -cell.col,
        End: 6 - cell.col,
      }
      if (!e.shiftKey && e.key in delta) {
        e.preventDefault()
        onSetHovered(null)
        moveRef.current(shift(cell.date, delta[e.key]), true, e.repeat, false)
      } else if (e.key === 'PageDown' || e.key === 'PageUp') {
        e.preventDefault()
        onSetHovered(null)
        const step = (e.key === 'PageDown' ? 1 : -1) * (e.shiftKey ? 12 : 1)
        moveRef.current(shiftMonth(cell.date, step), true, e.repeat, true)
      }
    },
    [onSetHovered]
  )

  const pageProps = {
    view,
    cursor,
    locale,
    minKey,
    maxKey,
    onRefuse,
  }

  return (
    <div ref={panelRef} className="ir-date-range-picker-panel">
      <CalendarHead
        {...pageProps}
        className="ir-date-range-picker-head"
        headRef={headRef}
        titleRef={titleRef}
        onStep={(months) => onMove(shiftMonth(cursor, months), false, false, true)}
        onView={onTurnTo}
      />
      {view !== 'days' && (
        <CalendarPeriods
          {...pageProps}
          view={view}
          selected={previewing ? [draftStart] : (committed ?? [])}
          today={today}
          gridRef={gridRef}
          activeRef={focusActiveDay}
          onMove={(to, repeat) => onMove(to, true, repeat, true)}
          onPick={onPickPeriod}
        />
      )}
      {view === 'days' && (
        <div
          className="ir-date-range-picker-days"
          role="group"
          aria-label={title}
          onPointerLeave={() => {
            if (previewing) onSetHovered(null)
          }}
        >
          {fmt.weekdays.map((d, i) => (
            <span key={i} aria-hidden>
              {d}
            </span>
          ))}
          <div ref={gridRef} className="ir-date-range-picker-grid">
            {days.map((cell) => {
              let edge: 'start' | 'end' | 'single' | undefined
              let inRange = false
              if (activeSpan) {
                const [a, b] = activeSpan
                if (a === b && cell.key === a) edge = 'single'
                else if (cell.key === a) edge = 'start'
                else if (cell.key === b) edge = 'end'
                else if (cell.key > a && cell.key < b) inRange = true
              }
              return (
                <RangeDayCell
                  key={cell.key}
                  cell={cell}
                  isCursor={cell.key === cursorKey}
                  isToday={Boolean(today && cell.key === today)}
                  edge={edge}
                  inRange={inRange}
                  preview={previewing}
                  activeRef={open ? focusActiveDay : undefined}
                  onHover={handleHover}
                  onPick={onPickDay}
                  onNavigate={handleNavigate}
                />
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
      {parsedPresets && (
        <div className="ir-date-range-picker-presets" role="group" aria-label="Range presets">
          {parsedPresets.map((preset) => {
            const active = Boolean(
              !previewing &&
                committed &&
                preset.ordered &&
                committed[0] === preset.ordered[0] &&
                committed[1] === preset.ordered[1]
            )
            return (
              <ActionKey
                key={preset.key}
                className="ir-date-range-picker-preset"
                aria-disabled={preset.disabled || undefined}
                aria-pressed={active}
                onClick={(e) => onPickPreset(preset.ordered, preset.tooEarly, preset.tooLate, e.currentTarget)}
              >
                {preset.label}
              </ActionKey>
            )
          })}
        </div>
      )}
    </div>
  )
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

  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLSpanElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<'min' | 'max' | null>(null)
  const prevPageRef = useRef({ page: pageOf(cursor, view), view, open: false })

  const shouldFocusDay = useRef(false)
  const focusActiveDay = useCallback((el: HTMLButtonElement | null) => {
    if (el && shouldFocusDay.current) {
      shouldFocusDay.current = false
      el.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (disabled && open) {
      shouldFocusDay.current = false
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

  const cursorKey = stamp(cursor)
  const fmt = getRangeLocale(locale)

  function limitMessage(side: 'min' | 'max') {
    if (side === 'min') {
      return minDate ? 'Earliest date is ' + fmt.shortDay.format(minDate) : 'No earlier dates available'
    }
    return maxDate ? 'Latest date is ' + fmt.shortDay.format(maxDate) : 'No later dates available'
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
    clearLimit()
    const [orderedStart, orderedEnd] = orderKeys(a, b)
    if (!committed || committed[0] !== orderedStart || committed[1] !== orderedEnd) {
      setRange({ start: orderedStart, end: orderedEnd })
    }
    const text = formatRange(parseDay(orderedStart), parseDay(orderedEnd), fmt, placeholder)
    setAnnouncement(label + ': ' + text)
    setDraftStart(null)
    setHovered(null)
    setOpen(false)
    respond(triggerRef.current, 'glow')
  }

  const pickDayRef = useRef<(cell: RangeDayData, target: HTMLButtonElement) => void>(() => {})
  pickDayRef.current = (cell, target) => {
    if (cell.blocked) {
      const side = cell.date.getFullYear() < 1 || (minKey && cell.key < minKey) ? 'min' : 'max'
      refuseLimit(side, target, false)
      return
    }
    clearLimit()
    if (draftStart === null) {
      setDraftStart(cell.key)
      setHovered(null)
      setCursor(cell.date)
      setAnnouncement('Start date ' + fmt.shortDay.format(cell.date) + '. Choose an end date.')
      return
    }
    commitRange(draftStart, cell.key)
  }

  const handlePickDay = useCallback((cell: RangeDayData, target: HTMLButtonElement) => {
    pickDayRef.current(cell, target)
  }, [])

  const pickPresetRef = useRef<
    (ordered: [string, string] | null, tooEarly: boolean, tooLate: boolean, target: HTMLButtonElement) => void
  >(() => {})
  pickPresetRef.current = (ordered, tooEarly, tooLate, target) => {
    if (!ordered) {
      respond(target, 'refuse')
      return
    }
    if (tooEarly || tooLate) {
      refuseLimit(tooEarly ? 'min' : 'max', target, false)
      return
    }
    const start = parseDay(ordered[0])
    if (start) setCursor(start)
    setView('days')
    commitRange(ordered[0], ordered[1])
  }

  const handlePickPreset = useCallback(
    (ordered: [string, string] | null, tooEarly: boolean, tooLate: boolean, target: HTMLButtonElement) => {
      pickPresetRef.current(ordered, tooEarly, tooLate, target)
    },
    []
  )

  const refuseRef = useRef(refuseLimit)
  refuseRef.current = refuseLimit
  const handleRefuse = useCallback((side: 'min' | 'max', target: Element | null) => {
    refuseRef.current(side, target, false)
  }, [])

  function turnTo(next: CalendarView) {
    clearLimit()
    setHovered(null)
    shouldFocusDay.current = true
    setView(next)
  }

  function pickPeriod(to: Date) {
    setCursor(clampDate(to, minDate, maxDate))
    turnTo(view === 'years' ? 'months' : 'days')
  }

  const triggerText = formatRange(startDate, endDate, fmt, placeholder)
  const hasValue = Boolean(startDate || endDate)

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
          clearLimit()
          if (nextOpen) {
            const now = new Date()
            const nowStamp = stamp(now)
            if (nowStamp !== today) setToday(nowStamp)
            const initial = startDate ?? makeDate(now.getFullYear(), now.getMonth(), now.getDate())
            shouldFocusDay.current = true
            setView('days')
            setCursor(clampDate(initial, minDate, maxDate))
          } else {
            shouldFocusDay.current = false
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
        <DateRangePanel
          locale={locale}
          placeholder={placeholder}
          open={open}
          view={view}
          cursor={cursor}
          draftStart={draftStart}
          hovered={hovered}
          committed={committed}
          today={today}
          minKey={minKey}
          maxKey={maxKey}
          limitNote={limitNote}
          presets={presets}
          panelRef={panelRef}
          headRef={headRef}
          titleRef={titleRef}
          gridRef={gridRef}
          focusActiveDay={focusActiveDay}
          onSetHovered={setHovered}
          onMove={move}
          onTurnTo={turnTo}
          onPickPeriod={pickPeriod}
          onPickDay={handlePickDay}
          onPickPreset={handlePickPreset}
          onRefuse={handleRefuse}
        />
      </Popover>
    </div>
  )
}
