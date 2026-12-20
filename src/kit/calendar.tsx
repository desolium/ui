// Shared by the two date pickers. Nothing here is exported from the package.
import { type KeyboardEvent, type RefCallback, type RefObject } from 'react'
import ChevronDown from 'lucide-react/icons/chevron-down'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import { ActionKey } from './shared'

const pad = (v: number) => String(v).padStart(2, '0')
const EASE = 'cubic-bezier(.2,.76,.2,1)'
const slides = new WeakMap<Element, Animation>()

export function isReduced(node: Element | null | undefined) {
  return Boolean(
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      node?.closest('[data-motion=reduced]')
  )
}

export function slideResolve(el: Element | null, deltaX: number) {
  if (!el || isReduced(el)) return
  slides.get(el)?.cancel()
  const slide = el.animate(
    [
      { translate: deltaX + 'px 0', opacity: 0.35, filter: 'blur(3px)' },
      { translate: '0 0', opacity: 1, filter: 'blur(0px)' },
    ],
    { duration: 120, easing: EASE }
  )
  slides.set(el, slide)
}

export function makeDate(year: number, monthIndex: number, day: number) {
  const date = new Date(0)
  date.setFullYear(year, monthIndex, day)
  date.setHours(12, 0, 0, 0)
  return date
}

export function parseDay(iso?: string): Date | null {
  if (!iso) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  if (year < 1 || year > 9999) return null
  const date = makeDate(year, monthIndex, day)
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return null
  return date
}

export function stamp(date: Date) {
  return (
    String(date.getFullYear()).padStart(4, '0') + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
  )
}

export function monthOf(date: Date) {
  return date.getFullYear() * 12 + date.getMonth()
}

export function shift(date: Date, days: number) {
  const next = new Date(date.getTime())
  next.setDate(date.getDate() + days)
  return next
}

export function shiftMonth(date: Date, by: number) {
  const next = makeDate(date.getFullYear(), date.getMonth() + by, 1)
  const last = makeDate(next.getFullYear(), next.getMonth() + 1, 0)
  next.setDate(Math.min(date.getDate(), last.getDate()))
  return next
}

export function clampDate(date: Date, min: Date | null, max: Date | null) {
  const key = stamp(date)
  if (min && key < stamp(min)) return min
  if (max && key > stamp(max)) return max
  return date
}

export function weekdayHeaders(locale: string) {
  return Array.from({ length: 7 }, (_, i) =>
    makeDate(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' })
  )
}

export function formatDay(date: Date, locale: string) {
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** One page of the calendar: the days of a month, the months of a year, or twelve years. */
export type CalendarView = 'days' | 'months' | 'years'
export type Limit = 'min' | 'max'

const firstYear = (year: number) => Math.floor((Math.max(1, year) - 1) / 12) * 12 + 1
const yearName = (year: number, locale: string) =>
  makeDate(Math.max(1, year), 5, 1).toLocaleDateString(locale, { year: 'numeric' })

/** Changes only when the calendar turns to another page of the same view. */
export function pageOf(cursor: Date, view: CalendarView) {
  if (view === 'days') return monthOf(cursor)
  return view === 'months' ? cursor.getFullYear() : firstYear(cursor.getFullYear())
}

function limitOf(first: Date, last: Date, minKey: string | null, maxKey: string | null): Limit | null {
  if (last.getFullYear() < 1 || (minKey && stamp(last) < minKey)) return 'min'
  if (first.getFullYear() > 9999 || (maxKey && stamp(first) > maxKey)) return 'max'
  return null
}

interface PageProps {
  view: CalendarView
  cursor: Date
  locale: string
  minKey: string | null
  maxKey: string | null
  onRefuse: (side: Limit, target: Element | null) => void
}

export function CalendarHead({
  view,
  cursor,
  locale,
  minKey,
  maxKey,
  onRefuse,
  onStep,
  onView,
  headRef,
  titleRef,
  className = '',
}: PageProps & {
  onStep: (months: number) => void
  onView: (view: CalendarView) => void
  headRef: RefObject<HTMLDivElement | null>
  titleRef: RefObject<HTMLSpanElement | null>
  className?: string
}) {
  const year = cursor.getFullYear()
  const start = firstYear(year)
  const page = {
    days: {
      title: cursor.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
      unit: 'month',
      months: 1,
      before: makeDate(year, cursor.getMonth(), 0),
      after: makeDate(year, cursor.getMonth() + 1, 1),
      next: 'months',
      hint: 'choose a month',
    },
    months: {
      title: yearName(year, locale),
      unit: 'year',
      months: 12,
      before: makeDate(year - 1, 11, 31),
      after: makeDate(year + 1, 0, 1),
      next: 'years',
      hint: 'choose a year',
    },
    years: {
      title: yearName(start, locale) + ' – ' + yearName(Math.min(9999, start + 11), locale),
      unit: '12 years',
      months: 144,
      before: makeDate(start - 1, 11, 31),
      after: makeDate(start + 12, 0, 1),
      next: 'days',
      hint: 'back to days',
    },
  }[view]
  const step = (side: Limit) => {
    const edge = side === 'min' ? page.before : page.after
    const blocked = limitOf(edge, edge, minKey, maxKey) === side
    const Icon = side === 'min' ? ChevronLeft : ChevronRight
    return (
      <ActionKey
        aria-label={(side === 'min' ? 'Previous ' : 'Next ') + page.unit}
        aria-disabled={blocked || undefined}
        onClick={() => {
          if (blocked) onRefuse(side, headRef.current)
          else onStep(side === 'min' ? -page.months : page.months)
        }}
      >
        <Icon size={16} aria-hidden />
      </ActionKey>
    )
  }
  return (
    <div ref={headRef} className={'ir-row ir-calendar-head ' + className}>
      {step('min')}
      <ActionKey
        className="ir-calendar-title"
        aria-label={page.title + ', ' + page.hint}
        data-view={view}
        onClick={() => onView(page.next as CalendarView)}
      >
        <span ref={titleRef}>{page.title}</span>
        <ChevronDown size={14} aria-hidden />
      </ActionKey>
      <span className="ir-sr" aria-live="polite">
        {page.title}
      </span>
      {step('max')}
    </div>
  )
}

/** Twelve months or twelve years in the space the days take. */
export function CalendarPeriods({
  view,
  cursor,
  locale,
  minKey,
  maxKey,
  onRefuse,
  onMove,
  onPick,
  selected,
  today,
  activeRef,
  gridRef,
}: PageProps & {
  view: 'months' | 'years'
  onMove: (to: Date, repeat: boolean) => void
  onPick: (to: Date) => void
  /** Chosen days. A month or year that holds one of them is marked. */
  selected: readonly string[]
  today: string
  activeRef: RefCallback<HTMLButtonElement>
  gridRef: RefObject<HTMLDivElement | null>
}) {
  const months = view === 'months'
  const year = cursor.getFullYear()
  const start = firstYear(year)
  const unit = months ? 1 : 12
  const active = months ? cursor.getMonth() : year - start
  return (
    <div
      key={view}
      ref={gridRef}
      className="ir-calendar-periods"
      role="group"
      aria-label={months ? 'Months in ' + yearName(year, locale) : 'Years'}
    >
      {Array.from({ length: 12 }, (_, i) => {
        const first = months ? makeDate(year, i, 1) : makeDate(start + i, 0, 1)
        const last = months ? makeDate(year, i + 1, 0) : makeDate(start + i, 11, 31)
        const limit = limitOf(first, last, minKey, maxKey)
        const size = months ? 7 : 4
        const key = stamp(first).slice(0, size)
        return (
          <ActionKey
            key={months ? i : start + i}
            ref={i === active ? activeRef : undefined}
            tabIndex={i === active ? 0 : -1}
            aria-disabled={limit ? true : undefined}
            aria-pressed={selected.some((day) => day.slice(0, size) === key)}
            aria-label={
              months ? first.toLocaleDateString(locale, { month: 'long', year: 'numeric' }) : undefined
            }
            data-today={today.slice(0, size) === key || undefined}
            onClick={(e) => {
              if (limit) onRefuse(limit, e.currentTarget)
              else onPick(shiftMonth(cursor, (i - active) * unit))
            }}
            onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
              if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
              const forward = e.currentTarget.matches(':dir(rtl)') ? -1 : 1
              const by: Record<string, number> = {
                ArrowLeft: -forward,
                ArrowRight: forward,
                ArrowUp: -3,
                ArrowDown: 3,
                Home: -(i % 3),
                End: 2 - (i % 3),
                PageUp: -12,
                PageDown: 12,
              }
              if (!(e.key in by)) return
              e.preventDefault()
              onMove(shiftMonth(cursor, by[e.key] * unit), e.repeat)
            }}
          >
            {months ? first.toLocaleDateString(locale, { month: 'short' }) : yearName(start + i, locale)}
          </ActionKey>
        )
      })}
    </div>
  )
}
