import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefCallback,
  type RefObject,
} from 'react'
import CalendarDays from 'lucide-react/icons/calendar-days'
import Clock from 'lucide-react/icons/clock-3'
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
import { ActionKey, clamp, useValue, type ValueProps } from './shared'
import { Popover } from './overlays'
import { pressFeedback } from './press'
import { respond } from './respond'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const pad = (v: number) => String(v).padStart(2, '0')
const FALLBACK_ISO = '2026-10-01'

interface DateLocaleCache {
  full: Intl.DateTimeFormat
  monthYear: Intl.DateTimeFormat
  shortDay: Intl.DateTimeFormat
  weekdays: string[]
}

const dateLocaleCache = new Map<string, DateLocaleCache>()
function getDateLocale(locale: string): DateLocaleCache {
  let cached = dateLocaleCache.get(locale)
  if (!cached) {
    const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
    cached = {
      full: new Intl.DateTimeFormat(locale, { dateStyle: 'full' }),
      monthYear: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
      shortDay: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }),
      weekdays: Array.from({ length: 7 }, (_, i) => weekdayFmt.format(makeDate(2024, 0, 1 + i))),
    }
    dateLocaleCache.set(locale, cached)
  }
  return cached
}

interface DayCellData {
  date: Date
  key: string
  dayNumber: number
  col: number
  outside: boolean
  blocked: boolean
  fullLabel: string
}

const DateDayCell = memo(function DateDayCell({
  cell,
  active,
  selected,
  isToday,
  activeRef,
  onSelect,
  onNavigate,
}: {
  cell: DayCellData
  active: boolean
  selected: boolean
  isToday: boolean
  activeRef?: RefCallback<HTMLButtonElement>
  onSelect: (cell: DayCellData, target: HTMLButtonElement) => void
  onNavigate: (cell: DayCellData, event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const handleClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => onSelect(cell, e.currentTarget),
    [cell, onSelect]
  )
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => onNavigate(cell, e),
    [cell, onNavigate]
  )
  return (
    <ActionKey
      ref={active ? activeRef : undefined}
      tabIndex={active ? 0 : -1}
      aria-disabled={cell.blocked || undefined}
      aria-label={cell.fullLabel}
      data-outside={cell.outside}
      data-today={isToday ? 'true' : undefined}
      aria-pressed={selected}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {cell.dayNumber}
    </ActionKey>
  )
})

function DatePickerPanel({
  locale,
  open,
  view,
  cursor,
  selectedKey,
  today,
  minKey,
  maxKey,
  limitNote,
  calendarRef,
  headRef,
  titleRef,
  gridRef,
  focusActiveDay,
  onMove,
  onTurnTo,
  onPickPeriod,
  onRefuse,
  onPickDay,
}: {
  locale: string
  open: boolean
  view: CalendarView
  cursor: Date
  selectedKey: string
  today: string
  minKey: string | null
  maxKey: string | null
  limitNote: string
  calendarRef: RefObject<HTMLDivElement | null>
  headRef: RefObject<HTMLDivElement | null>
  titleRef: RefObject<HTMLSpanElement | null>
  gridRef: RefObject<HTMLDivElement | null>
  focusActiveDay: RefCallback<HTMLButtonElement>
  onMove: (to: Date, focusGrid: boolean, isRepeat?: boolean, paged?: boolean) => void
  onTurnTo: (next: CalendarView) => void
  onPickPeriod: (to: Date) => void
  onRefuse: (side: 'min' | 'max', target: Element | null) => void
  onPickDay: (cell: DayCellData, target: HTMLButtonElement) => void
}) {
  const cursorYear = cursor.getFullYear()
  const cursorMonth = cursor.getMonth()
  const cursorKey = stamp(cursor)
  const fmt = getDateLocale(locale)
  const title = fmt.monthYear.format(cursor)

  const days = useMemo<DayCellData[]>(() => {
    const first = makeDate(cursorYear, cursorMonth, 1)
    const start = shift(first, -((first.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => {
      const date = shift(start, i)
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

  const moveRef = useRef(onMove)
  moveRef.current = onMove

  const handleNavigate = useCallback((cell: DayCellData, e: KeyboardEvent<HTMLButtonElement>) => {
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
      moveRef.current(shift(cell.date, delta[e.key]), true, e.repeat, false)
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault()
      const step = (e.key === 'PageDown' ? 1 : -1) * (e.shiftKey ? 12 : 1)
      moveRef.current(shiftMonth(cell.date, step), true, e.repeat, true)
    }
  }, [])

  const pageProps = {
    view,
    cursor,
    locale,
    minKey,
    maxKey,
    onRefuse,
  }

  return (
    <div ref={calendarRef} className="ir-calendar">
      <CalendarHead
        {...pageProps}
        headRef={headRef}
        titleRef={titleRef}
        onStep={(months) => onMove(shiftMonth(cursor, months), false, false, true)}
        onView={onTurnTo}
      />
      {view !== 'days' && (
        <CalendarPeriods
          {...pageProps}
          view={view}
          selected={selectedKey ? [selectedKey] : []}
          today={today}
          gridRef={gridRef}
          activeRef={focusActiveDay}
          onMove={(to, repeat) => onMove(to, true, repeat, true)}
          onPick={onPickPeriod}
        />
      )}
      {view === 'days' && (
        <div className="ir-days" role="group" aria-label={title}>
          {fmt.weekdays.map((d, i) => (
            <span key={i} aria-hidden>
              {d}
            </span>
          ))}
          <div ref={gridRef} className="ir-days-grid">
            {days.map((cell) => (
              <DateDayCell
                key={cell.key}
                cell={cell}
                active={cell.key === cursorKey}
                selected={selectedKey === cell.key}
                isToday={Boolean(today && cell.key === today)}
                activeRef={open ? focusActiveDay : undefined}
                onSelect={onPickDay}
                onNavigate={handleNavigate}
              />
            ))}
          </div>
        </div>
      )}
      {limitNote && <div className="ir-calendar-note">{limitNote}</div>}
    </div>
  )
}

export interface DatePickerProps extends ValueProps<string> {
  label: string
  min?: string
  max?: string
  placeholder?: string
  locale?: string
  name?: string
  disabled?: boolean
}

export function DatePicker({
  label,
  min,
  max,
  placeholder = 'Choose date',
  locale = 'en-US',
  name,
  disabled,
  ...props
}: DatePickerProps) {
  const [day, set] = useValue(props, '')
  const selected = parseDay(day)
  const selectedKey = selected ? stamp(selected) : ''

  const rawMin = parseDay(min)
  const rawMax = parseDay(max)
  const validBounds = !rawMin || !rawMax || stamp(rawMin) <= stamp(rawMax)
  const minDate = validBounds ? rawMin : null
  const maxDate = validBounds ? rawMax : null
  const minKey = minDate ? stamp(minDate) : null
  const maxKey = maxDate ? stamp(maxDate) : null

  const [open, toggle] = useState(false)
  const [view, setView] = useState<CalendarView>('days')
  const [cursor, go] = useState<Date>(() => selected ?? parseDay(FALLBACK_ISO)!)
  const [today, setToday] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [limitNote, setLimitNote] = useState('')

  const triggerRef = useRef<HTMLButtonElement>(null)
  const calendarRef = useRef<HTMLDivElement>(null)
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
      toggle(false)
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
  const fmt = getDateLocale(locale)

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
      refuseLimit(tooEarly ? 'min' : 'max', paged ? headRef.current : calendarRef.current, isRepeat)
      return
    }
    // Turning a whole year keeps the same month cell, which already has focus.
    const sameCell =
      (view === 'months' && next.getMonth() === cursor.getMonth()) ||
      (view === 'years' && next.getFullYear() === cursor.getFullYear())
    if (focusGrid && nextKey !== cursorKey && !sameCell) shouldFocusDay.current = true
    go(next)
    if (blockedPage) {
      refuseLimit(tooEarly ? 'min' : 'max', headRef.current, isRepeat)
    } else {
      clearLimit()
      setAnnouncement('')
    }
  }

  function turnTo(next: CalendarView) {
    clearLimit()
    shouldFocusDay.current = true
    setView(next)
  }

  function pickPeriod(to: Date) {
    go(clampDate(to, minDate, maxDate))
    turnTo(view === 'years' ? 'months' : 'days')
  }

  const pickDayRef = useRef<(cell: DayCellData, target: HTMLButtonElement) => void>(() => {})
  pickDayRef.current = (cell, target) => {
    if (cell.blocked) {
      const side = cell.date.getFullYear() < 1 || (minKey && cell.key < minKey) ? 'min' : 'max'
      refuseLimit(side, target, false)
      return
    }
    clearLimit()
    set(cell.key)
    setAnnouncement(label + ': ' + fmt.shortDay.format(cell.date))
    toggle(false)
    respond(triggerRef.current, 'glow')
  }

  const handlePickDay = useCallback((cell: DayCellData, target: HTMLButtonElement) => {
    pickDayRef.current(cell, target)
  }, [])

  const refuseRef = useRef(refuseLimit)
  refuseRef.current = refuseLimit
  const handleRefuse = useCallback((side: 'min' | 'max', target: Element | null) => {
    refuseRef.current(side, target, false)
  }, [])

  return (
    <>
      {name && <input type="hidden" name={name} disabled={disabled} value={selectedKey} />}
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      <Popover
        open={open}
        onOpenChange={(v) => {
          if (disabled && v) return
          clearLimit()
          if (v) {
            const now = new Date()
            const nowStamp = stamp(now)
            if (nowStamp !== today) setToday(nowStamp)
            const initial = selected ?? makeDate(now.getFullYear(), now.getMonth(), now.getDate())
            shouldFocusDay.current = true
            setView('days')
            go(clampDate(initial, minDate, maxDate))
          } else {
            shouldFocusDay.current = false
          }
          toggle(v)
        }}
        label={label}
        trigger={
          <button
            ref={triggerRef}
            type="button"
            className="iris ir-input ir-select"
            data-disabled={disabled || undefined}
            {...pressFeedback}
            disabled={disabled}
          >
            <span className="ir-label">
              <CalendarDays size={16} aria-hidden />
              <span className="ir-cut">{label}</span>
            </span>
            <span className={selected ? 'ir-value' : 'ir-value ir-date-placeholder'}>
              {selected ? fmt.shortDay.format(selected) : placeholder}
            </span>
          </button>
        }
      >
        <DatePickerPanel
          locale={locale}
          open={open}
          view={view}
          cursor={cursor}
          selectedKey={selectedKey}
          today={today}
          minKey={minKey}
          maxKey={maxKey}
          limitNote={limitNote}
          calendarRef={calendarRef}
          headRef={headRef}
          titleRef={titleRef}
          gridRef={gridRef}
          focusActiveDay={focusActiveDay}
          onMove={move}
          onTurnTo={turnTo}
          onPickPeriod={pickPeriod}
          onRefuse={handleRefuse}
          onPickDay={handlePickDay}
        />
      </Popover>
    </>
  )
}

function parseTime(value: string): [number, number] {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(value)
  if (!match) return [0, 0]
  return [clamp(Number(match[1]), 0, 23), clamp(Number(match[2]), 0, 59)]
}

export interface TimeFieldProps extends ValueProps<string> {
  label: string
  disabled?: boolean
  name?: string
}

export function TimeField({ label, disabled, name, ...props }: TimeFieldProps) {
  const [time, set] = useValue(props, '00:00')
  const [h, m] = parseTime(time)
  const formatted = pad(h) + ':' + pad(m)
  const [draft, edit] = useState<{ index: number; text: string } | null>(null)
  const [note, setNote] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const noteId = useId()

  const compactRef = useRef<HTMLDivElement>(null)
  const inputsRef = useRef<(HTMLInputElement | null)[]>([])
  const skipBlur = useRef(false)
  const wallRef = useRef<number | null>(null)
  const repeatingRef = useRef(false)
  const pendingSelectRef = useRef<number | null>(null)

  useBeforePaint(() => {
    const index = pendingSelectRef.current
    if (index === null) return
    pendingSelectRef.current = null
    const target = inputsRef.current[index]
    if (target && target.ownerDocument.activeElement === target) target.select()
  }, [h, m, draft])

  function selectSegment(index: number) {
    pendingSelectRef.current = index
    const target = inputsRef.current[index]
    if (target && target.ownerDocument.activeElement === target) target.select()
  }

  useEffect(() => {
    if (disabled) {
      edit(null)
      wallRef.current = null
      setNote('')
      setAnnouncement('')
    }
  }, [disabled])

  function clearNote() {
    if (wallRef.current !== null) wallRef.current = null
    if (note) setNote('')
    if (announcement) setAnnouncement('')
  }

  function refuseSegment(index: number) {
    if (repeatingRef.current && wallRef.current === index) return
    const message = index ? 'Minutes must be 00 to 59' : 'Hours must be 00 to 23'
    respond(compactRef.current, 'refuse')
    setNote(message)
    if (wallRef.current !== index) {
      wallRef.current = index
      setAnnouncement(message)
    }
  }

  function update(index: number, n: number) {
    const limit = index ? 60 : 24
    const number = ((n % limit) + limit) % limit
    set(index ? pad(h) + ':' + pad(number) : pad(number) + ':' + pad(m))
    edit(null)
  }

  function focusSegment(index: number) {
    const field = inputsRef.current[index]
    if (!field) return
    field.focus()
    field.select()
  }

  function jumpSegment(from: number, to: number, commitDraft: boolean, completed = false) {
    clearNote()
    if (commitDraft && draft?.index === from && draft.text !== '') {
      update(from, Number(draft.text))
      if (completed && from === 0) respond(inputsRef.current[0], 'pop')
    } else {
      edit(null)
    }
    if (inputsRef.current[to]) {
      skipBlur.current = true
      focusSegment(to)
    }
  }

  return (
    <div
      className="iris ir-row ir-clock"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      <span className="ir-label">
        <Clock size={16} aria-hidden />
        <span className="ir-cut">{label}</span>
      </span>
      {name && <input type="hidden" disabled={disabled} name={name} value={formatted} />}
      <div ref={compactRef} className="ir-compact" data-refused={note ? 'true' : undefined}>
        {[h, m].map((value, i) => {
          const max = i ? 59 : 23
          const isEditing = draft?.index === i
          const text = isEditing ? draft.text : pad(value)
          const numeric = isEditing && draft.text !== '' ? Number(draft.text) : value
          return (
            <Fragment key={i}>
              {i === 1 && (
                <span className="ir-clock-sep" aria-hidden>
                  :
                </span>
              )}
              <input
                ref={(el) => {
                  inputsRef.current[i] = el
                }}
                inputMode="numeric"
                role="spinbutton"
                aria-label={label + ' ' + (i ? 'minutes' : 'hours')}
                aria-valuenow={numeric}
                aria-valuetext={pad(numeric)}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-invalid={note ? true : undefined}
                aria-describedby={note ? noteId : undefined}
                disabled={disabled}
                value={text}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text').trim()
                  const match = /^(\d{1,2})\s*:\s*(\d{1,2})$/.exec(pasted)
                  if (!match) return
                  e.preventDefault()
                  const hh = Number(match[1])
                  const mm = Number(match[2])
                  if (hh > 23) {
                    refuseSegment(0)
                    return
                  }
                  if (mm > 59) {
                    refuseSegment(1)
                    return
                  }
                  clearNote()
                  edit(null)
                  set(pad(hh) + ':' + pad(mm))
                  respond(compactRef.current, 'glow')
                  selectSegment(i)
                }}
                onChange={(e) => {
                  const next = e.target.value
                  if (!/^\d{0,2}$/.test(next) || (next !== '' && Number(next) > max)) {
                    refuseSegment(i)
                    return
                  }
                  clearNote()
                  if (next.length === 2 || (next.length === 1 && Number(next) > (i ? 5 : 2))) {
                    update(i, Number(next))
                    if (!i) {
                      respond(inputsRef.current[0], 'pop')
                      queueMicrotask(() => focusSegment(1))
                    } else {
                      respond(compactRef.current, 'glow')
                    }
                  } else {
                    edit({ index: i, text: next })
                  }
                }}
                onBlur={() => {
                  repeatingRef.current = false
                  clearNote()
                  if (skipBlur.current) {
                    skipBlur.current = false
                    return
                  }
                  if (draft?.index === i) {
                    if (draft.text !== '') update(i, Number(draft.text))
                    else edit(null)
                  }
                }}
                onKeyUp={() => {
                  repeatingRef.current = false
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return
                  if (e.altKey || e.ctrlKey || e.metaKey) return
                  repeatingRef.current = e.repeat
                  if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
                    e.preventDefault()
                    clearNote()
                    const page = i ? 15 : 4
                    const target =
                      e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? max
                          : e.key === 'PageUp'
                            ? numeric + page
                            : e.key === 'PageDown'
                              ? numeric - page
                              : numeric + (e.key === 'ArrowUp' ? 1 : -1)
                    update(i, target)
                    selectSegment(i)
                    return
                  }
                  if (e.key === 'ArrowRight' && i === 0) {
                    e.preventDefault()
                    jumpSegment(0, 1, true)
                    return
                  }
                  if (e.key === 'ArrowLeft' && i === 1) {
                    e.preventDefault()
                    jumpSegment(1, 0, true)
                    return
                  }
                  if (e.key === ':' && i === 0) {
                    e.preventDefault()
                    jumpSegment(0, 1, true, true)
                    return
                  }
                  if (e.key === 'Backspace' && i === 1 && isEditing && draft.text === '') {
                    e.preventDefault()
                    jumpSegment(1, 0, false)
                    return
                  }
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    clearNote()
                    if (isEditing && draft.text !== '') {
                      update(i, Number(draft.text))
                      if (i === 0) respond(inputsRef.current[0], 'pop')
                      else respond(compactRef.current, 'glow')
                    } else {
                      edit(null)
                    }
                    selectSegment(i)
                    return
                  }
                  if (e.key === 'Escape' && isEditing) {
                    e.preventDefault()
                    e.stopPropagation()
                    clearNote()
                    edit(null)
                    selectSegment(i)
                  }
                }}
              />
            </Fragment>
          )
        })}
      </div>
      {note && (
        <span id={noteId} className="ir-clock-note">
          {note}
        </span>
      )}
    </div>
  )
}
