import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import CalendarDays from 'lucide-react/icons/calendar-days'
import Clock from 'lucide-react/icons/clock-3'
import {
  CalendarHead,
  CalendarPeriods,
  clampDate,
  formatDay,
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
import { ActionKey, clamp, useValue, type ValueProps } from './shared'
import { Popover } from './overlays'
import { pressFeedback } from './press'
import { respond } from './respond'

const pad = (v: number) => String(v).padStart(2, '0')
const FALLBACK_ISO = '2026-10-01'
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
    setToday(stamp(new Date()))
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
  const first = makeDate(cursor.getFullYear(), cursor.getMonth(), 1)
  const start = shift(first, -((first.getDay() + 6) % 7))
  const title = cursor.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  const headers = weekdayHeaders(locale)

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

  const pageProps = {
    view,
    cursor,
    locale,
    minKey,
    maxKey,
    onRefuse: (side: 'min' | 'max', target: Element | null) => refuseLimit(side, target, false),
  }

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
            const initial = selected ?? parseDay(today) ?? makeDate(now.getFullYear(), now.getMonth(), now.getDate())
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
              {selected ? formatDay(selected, locale) : placeholder}
            </span>
          </button>
        }
      >
        <div ref={calendarRef} className="ir-calendar">
          <CalendarHead
            {...pageProps}
            headRef={headRef}
            titleRef={titleRef}
            onStep={(months) => move(shiftMonth(cursor, months), false, false, true)}
            onView={turnTo}
          />
          {view !== 'days' && (
            <CalendarPeriods
              {...pageProps}
              view={view}
              selected={selectedKey ? [selectedKey] : []}
              today={today}
              gridRef={gridRef}
              activeRef={focusActiveDay}
              onMove={(to, repeat) => move(to, true, repeat, true)}
              onPick={pickPeriod}
            />
          )}
          {view === 'days' && (
            <div className="ir-days" role="group" aria-label={title}>
              {headers.map((d, i) => (
                <span key={i} aria-hidden>
                  {d}
                </span>
              ))}
              <div ref={gridRef} className="ir-days-grid">
                {Array.from({ length: 42 }, (_, i) => {
                  const date = shift(start, i)
                  const key = stamp(date)
                  const active = key === cursorKey
                  const blocked = isBlocked(date)
                  return (
                    <ActionKey
                      key={key}
                      ref={active && open ? focusActiveDay : undefined}
                      tabIndex={active ? 0 : -1}
                      aria-disabled={blocked || undefined}
                      aria-label={date.toLocaleDateString(locale, { dateStyle: 'full' })}
                      data-outside={date.getMonth() !== cursor.getMonth()}
                      data-today={today && key === today ? 'true' : undefined}
                      aria-pressed={selectedKey === key}
                      onClick={(e) => {
                        if (blocked) {
                          const side = date.getFullYear() < 1 || (minKey && key < minKey) ? 'min' : 'max'
                          refuseLimit(side, e.currentTarget, false)
                          return
                        }
                        clearLimit()
                        set(key)
                        setAnnouncement(label + ': ' + formatDay(date, locale))
                        toggle(false)
                        respond(triggerRef.current, 'glow')
                      }}
                      onKeyDown={(e) => {
                        if (e.altKey || e.ctrlKey || e.metaKey) return
                        const rtl = e.currentTarget.matches(':dir(rtl)')
                        const delta: Record<string, number> = {
                          ArrowLeft: rtl ? 1 : -1,
                          ArrowRight: rtl ? -1 : 1,
                          ArrowUp: -7,
                          ArrowDown: 7,
                          Home: -(i % 7),
                          End: 6 - (i % 7),
                        }
                        if (!e.shiftKey && e.key in delta) {
                          e.preventDefault()
                          move(shift(date, delta[e.key]), true, e.repeat, false)
                        } else if (e.key === 'PageDown' || e.key === 'PageUp') {
                          e.preventDefault()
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
          {limitNote && <div className="ir-calendar-note">{limitNote}</div>}
        </div>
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
                  requestAnimationFrame(() => {
                    const target = inputsRef.current[i]
                    if (target && target.ownerDocument.activeElement === target) target.select()
                  })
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
                  const input = e.currentTarget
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
                    requestAnimationFrame(() => {
                      if (input.ownerDocument.activeElement === input) input.select()
                    })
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
                    requestAnimationFrame(() => {
                      if (input.ownerDocument.activeElement === input) input.select()
                    })
                    return
                  }
                  if (e.key === 'Escape' && isEditing) {
                    e.preventDefault()
                    e.stopPropagation()
                    clearNote()
                    edit(null)
                    requestAnimationFrame(() => {
                      if (input.ownerDocument.activeElement === input) input.select()
                    })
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
