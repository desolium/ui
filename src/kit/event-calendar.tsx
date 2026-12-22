import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import X from 'lucide-react/icons/x'
import { ActionKey, holdSelection, useValue, type Tone, type ValueProps } from './shared'
import { pressFeedback } from './press'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface CalendarEvent {
  id: string
  title: string
  date: string
  time?: string
  icon?: ReactNode
  muted?: boolean
  tone?: Tone
}

export interface EventCalendarProps extends ValueProps<string> {
  label: string
  events: readonly CalendarEvent[]
  month?: string
  defaultMonth?: string
  onMonthChange?: (month: string) => void
  onEventSelect?: (id: string) => void
  onEventMove?: (id: string, date: string) => void
  today?: string
  weekStartsOn?: 0 | 1
  locale?: string
}

interface EventPointerDrag {
  event: CalendarEvent
  targetDate: string | null
  touch: boolean
  theme?: string
  motion?: string
}

interface PendingEventDrag {
  pointerId: number
  event: CalendarEvent
  startX: number
  startY: number
  grabX: number
  grabY: number
  touch: boolean
  timer: number | null
  active: boolean
  lastX: number
  lastY: number
}

interface KeyboardMoveState {
  id: string
  title: string
  originDate: string
  targetDate: string
  source: 'pill' | 'agenda'
}

type FocusTarget =
  | { kind: 'day'; key: string }
  | { kind: 'event'; id: string; source: 'pill' | 'agenda'; fallbackDay: string }

const FALLBACK_MONTH = '2026-10'
const MOUSE_THRESHOLD = 4
const TOUCH_TOLERANCE = 8
const LONG_PRESS_MS = 280
const pad = (v: number) => String(v).padStart(2, '0')

function makeUtcDate(year: number, monthIndex: number, day: number) {
  const date = new Date(Date.UTC(year, monthIndex, day))
  date.setUTCFullYear(year, monthIndex, day)
  return date
}

function parseUtcDay(iso?: string): Date | null {
  if (!iso) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  if (year < 1 || year > 9999) return null
  const date = makeUtcDate(year, monthIndex, day)
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== monthIndex ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date
}

function parseUtcMonth(ym?: string): { year: number; monthIndex: number } | null {
  if (!ym) return null
  const match = /^(\d{4})-(\d{2})$/.exec(ym)
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  if (year < 1 || year > 9999 || monthIndex < 0 || monthIndex > 11) return null
  return { year, monthIndex }
}

function formatIsoDay(date: Date) {
  return (
    String(date.getUTCFullYear()).padStart(4, '0') +
    '-' +
    pad(date.getUTCMonth() + 1) +
    '-' +
    pad(date.getUTCDate())
  )
}

function formatIsoMonth(date: Date) {
  return String(date.getUTCFullYear()).padStart(4, '0') + '-' + pad(date.getUTCMonth() + 1)
}

function addUtcDays(date: Date, days: number) {
  return makeUtcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days)
}

function addUtcMonths(date: Date, by: number) {
  const first = makeUtcDate(date.getUTCFullYear(), date.getUTCMonth() + by, 1)
  const last = makeUtcDate(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)
  return makeUtcDate(
    first.getUTCFullYear(),
    first.getUTCMonth(),
    Math.min(date.getUTCDate(), last.getUTCDate())
  )
}

function createUtcFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
  }
}

function isVisibleControl(el: HTMLElement | undefined): el is HTMLButtonElement {
  return Boolean(el && el.getClientRects().length > 0)
}

export function EventCalendar({
  label,
  events = [],
  month,
  defaultMonth,
  onMonthChange,
  onEventSelect,
  onEventMove,
  today,
  weekStartsOn = 1,
  locale = 'en-US',
  ...props
}: EventCalendarProps) {
  const baseId = useId()
  const monthHeadingId = baseId + '-month'
  const moveHelpId = baseId + '-move-help'

  const [selectedRaw, setSelectedRaw] = useValue(props, '')
  const selectedDate = parseUtcDay(selectedRaw)
  const selectedKey = selectedDate ? formatIsoDay(selectedDate) : ''
  const todayDate = parseUtcDay(today)
  const todayKey = todayDate ? formatIsoDay(todayDate) : ''

  const initialMonth = useMemo(() => {
    if (parseUtcMonth(month)) return month!
    if (parseUtcMonth(defaultMonth)) return defaultMonth!
    if (selectedDate) return formatIsoMonth(selectedDate)
    if (todayDate) return formatIsoMonth(todayDate)
    for (const ev of events) {
      const parsed = parseUtcDay(ev.date)
      if (parsed) return formatIsoMonth(parsed)
    }
    return FALLBACK_MONTH
  }, [])

  const [localMonth, setLocalMonth] = useState(initialMonth)
  const activeMonthStr = parseUtcMonth(month) ? month! : localMonth
  const parsedMonth = parseUtcMonth(activeMonthStr) ?? { year: 2026, monthIndex: 9 }
  const firstOfMonth = makeUtcDate(parsedMonth.year, parsedMonth.monthIndex, 1)

  const [cursorIso, setCursorIso] = useState<string>(() => {
    if (selectedKey) return selectedKey
    if (todayKey && todayKey.startsWith(activeMonthStr + '-')) return todayKey
    return activeMonthStr + '-01'
  })

  const [expandedDay, setExpandedDay] = useState<string | null>(null)
  const [pointerDrag, setPointerDrag] = useState<EventPointerDrag | null>(null)
  const [kbMove, setKbMove] = useState<KeyboardMoveState | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const rootRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const cellRefs = useRef(new Map<string, HTMLDivElement>())
  const dayRefs = useRef(new Map<string, HTMLButtonElement>())
  const pillRefs = useRef(new Map<string, HTMLButtonElement>())
  const agendaRefs = useRef(new Map<string, HTMLButtonElement>())

  const formatters = useMemo(
    () => ({
      full: createUtcFormatter(locale, { dateStyle: 'full' }),
      month: createUtcFormatter(locale, { month: 'long', year: 'numeric' }),
      agenda: createUtcFormatter(locale, { weekday: 'short', month: 'short', day: 'numeric' }),
      wdShort: createUtcFormatter(locale, { weekday: 'short' }),
      wdNarrow: createUtcFormatter(locale, { weekday: 'narrow' }),
      wdLong: createUtcFormatter(locale, { weekday: 'long' }),
    }),
    [locale]
  )
  const formattersRef = useRef(formatters)
  formattersRef.current = formatters

  const pendingDragRef = useRef<PendingEventDrag | null>(null)
  const pointerDragRef = useRef<EventPointerDrag | null>(null)
  const kbMoveRef = useRef<KeyboardMoveState | null>(null)
  const onEventMoveRef = useRef(onEventMove)
  const onMonthChangeRef = useRef(onMonthChange)
  const monthPropRef = useRef(month)
  const activeMonthRef = useRef(activeMonthStr)
  const pendingFocusRef = useRef<FocusTarget | null>(null)
  const movingFocusRef = useRef(false)
  const suppressClickRef = useRef(false)
  const suppressClickTimerRef = useRef<number | null>(null)
  const lastAnnouncementRef = useRef('')
  const cleanupDragRef = useRef<(() => void) | null>(null)

  pointerDragRef.current = pointerDrag
  kbMoveRef.current = kbMove
  onEventMoveRef.current = onEventMove
  onMonthChangeRef.current = onMonthChange
  monthPropRef.current = month
  activeMonthRef.current = activeMonthStr

  const movable = Boolean(onEventMove)

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  function changeMonth(next: string) {
    if (Object.is(activeMonthRef.current, next)) return
    if (monthPropRef.current === undefined) setLocalMonth(next)
    onMonthChangeRef.current?.(next)
  }

  function selectDay(key: string, date: Date, silent?: boolean) {
    setSelectedRaw(key)
    setCursorIso(key)
    const dayMonth = formatIsoMonth(date)
    if (dayMonth !== activeMonthRef.current) changeMonth(dayMonth)
    if (expandedDay && expandedDay !== key) setExpandedDay(null)
    if (!silent) {
      const count = eventsByDate.get(key)?.length ?? 0
      const full = formattersRef.current.full.format(date)
      announce(
        count > 0
          ? `${full}, ${count} ${count === 1 ? 'event' : 'events'}`
          : `${full}, no events`
      )
    }
  }

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const ev of events) {
      const parsed = parseUtcDay(ev.date)
      if (!parsed) continue
      const key = formatIsoDay(parsed)
      const list = map.get(key)
      if (list) list.push(ev)
      else map.set(key, [ev])
    }
    return map
  }, [events])

  const { weeks, visibleKeys, fullDateByKey } = useMemo(() => {
    const start = makeUtcDate(parsedMonth.year, parsedMonth.monthIndex, 1)
    const daysInMonth = makeUtcDate(parsedMonth.year, parsedMonth.monthIndex + 1, 0).getUTCDate()
    const offset = (start.getUTCDay() - weekStartsOn + 7) % 7
    const totalWeeks = Math.ceil((offset + daysInMonth) / 7)
    const gridStart = addUtcDays(start, -offset)
    const rows: Date[][] = []
    const keys = new Set<string>()
    const labels = new Map<string, string>()
    for (let w = 0; w < totalWeeks; w++) {
      const row: Date[] = []
      for (let d = 0; d < 7; d++) {
        const cellDate = addUtcDays(gridStart, w * 7 + d)
        const key = formatIsoDay(cellDate)
        row.push(cellDate)
        keys.add(key)
        labels.set(key, formatters.full.format(cellDate))
      }
      rows.push(row)
    }
    return { weeks: rows, visibleKeys: keys, fullDateByKey: labels }
  }, [parsedMonth.year, parsedMonth.monthIndex, weekStartsOn, formatters.full])

  const weekdays = useMemo(() => {
    const startDay = weekStartsOn === 0 ? 7 : 8
    return Array.from({ length: 7 }, (_, i) => {
      const refDate = makeUtcDate(2024, 0, startDay + i)
      return {
        short: formatters.wdShort.format(refDate),
        narrow: formatters.wdNarrow.format(refDate),
        long: formatters.wdLong.format(refDate),
      }
    })
  }, [formatters.wdShort, formatters.wdNarrow, formatters.wdLong, weekStartsOn])

  const monthTitle = useMemo(
    () => formatters.month.format(firstOfMonth),
    [formatters.month, parsedMonth.year, parsedMonth.monthIndex]
  )

  const activeDayKey = visibleKeys.has(cursorIso)
    ? cursorIso
    : selectedKey && visibleKeys.has(selectedKey)
      ? selectedKey
      : todayKey && visibleKeys.has(todayKey)
        ? todayKey
        : formatIsoDay(firstOfMonth)

  const canPrevMonth = parsedMonth.year > 1 || parsedMonth.monthIndex > 0
  const canNextMonth = parsedMonth.year < 9999 || parsedMonth.monthIndex < 11

  useBeforePaint(() => {
    const target = pendingFocusRef.current
    if (!target) {
      movingFocusRef.current = false
      return
    }
    pendingFocusRef.current = null
    movingFocusRef.current = true
    if (target.kind === 'day') {
      dayRefs.current.get(target.key)?.focus({ preventScroll: true })
      movingFocusRef.current = false
      return
    }
    const primary =
      target.source === 'pill'
        ? pillRefs.current.get(target.id)
        : agendaRefs.current.get(target.id)
    const secondary =
      target.source === 'pill'
        ? agendaRefs.current.get(target.id)
        : pillRefs.current.get(target.id)
    if (isVisibleControl(primary)) {
      primary.focus({ preventScroll: true })
    } else if (isVisibleControl(secondary)) {
      secondary.focus({ preventScroll: true })
    } else {
      dayRefs.current.get(target.fallbackDay)?.focus({ preventScroll: true })
    }
    movingFocusRef.current = false
  }, [activeMonthStr, cursorIso, selectedKey, kbMove, events])

  useBeforePaint(() => {
    const pending = pendingDragRef.current
    const ghost = ghostRef.current
    if (!pointerDrag || !pending || !ghost) return
    ghost.style.transform = `translate3d(${pending.lastX - pending.grabX}px, ${pending.lastY - pending.grabY}px, 0)`
  }, [pointerDrag?.event.id])

  useEffect(() => {
    if (!movable) {
      if (cleanupDragRef.current) {
        cleanupDragRef.current()
        cleanupDragRef.current = null
      }
      if (pointerDragRef.current) setPointerDrag(null)
      if (kbMoveRef.current) setKbMove(null)
    }
  }, [movable])

  useEffect(() => {
    if (kbMove && !events.some((ev) => ev.id === kbMove.id)) {
      setKbMove(null)
    }
    if (pointerDrag && !events.some((ev) => ev.id === pointerDrag.event.id)) {
      if (cleanupDragRef.current) {
        cleanupDragRef.current()
        cleanupDragRef.current = null
      }
      setPointerDrag(null)
    }
  }, [events, kbMove, pointerDrag])

  useEffect(() => {
    return () => {
      if (cleanupDragRef.current) {
        cleanupDragRef.current()
        cleanupDragRef.current = null
      }
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current)
        suppressClickTimerRef.current = null
      }
    }
  }, [])

  function snapshotCellRects() {
    const rects: { key: string; left: number; right: number; top: number; bottom: number }[] = []
    for (const [key, el] of cellRefs.current) {
      const rect = el.getBoundingClientRect()
      rects.push({ key, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })
    }
    return rects
  }

  function hitTestCached(
    rects: readonly { key: string; left: number; right: number; top: number; bottom: number }[],
    clientX: number,
    clientY: number
  ): string | null {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i]
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return r.key
      }
    }
    return null
  }

  function startEventPointerDrag(e: ReactPointerEvent<HTMLButtonElement>, ev: CalendarEvent) {
    if (!movable || e.button !== 0 || !e.isPrimary) return
    if (pendingDragRef.current) return
    if (kbMoveRef.current) setKbMove(null)

    const rect = e.currentTarget.getBoundingClientRect()
    const touch = e.pointerType === 'touch'
    const pending: PendingEventDrag = {
      pointerId: e.pointerId,
      event: ev,
      startX: e.clientX,
      startY: e.clientY,
      grabX: Math.min(Math.max(e.clientX - rect.left, 12), 140),
      grabY: Math.min(Math.max(e.clientY - rect.top, 8), 24),
      touch,
      timer: null,
      active: false,
      lastX: e.clientX,
      lastY: e.clientY,
    }
    pendingDragRef.current = pending
    holdSelection(e.currentTarget)

    const controller = new AbortController()
    const { signal } = controller
    let cachedRects: { key: string; left: number; right: number; top: number; bottom: number }[] | null = null

    function teardown() {
      if (pending.timer !== null) {
        window.clearTimeout(pending.timer)
        pending.timer = null
      }
      cachedRects = null
      controller.abort()
      const root = rootRef.current
      if (root && root.hasPointerCapture(pending.pointerId)) {
        try {
          root.releasePointerCapture(pending.pointerId)
        } catch {
          // Capture may already have been released.
        }
      }
      if (pendingDragRef.current === pending) pendingDragRef.current = null
      if (cleanupDragRef.current === teardown) cleanupDragRef.current = null
    }
    cleanupDragRef.current = teardown

    function activate() {
      if (pending.active) return
      pending.active = true
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current)
        suppressClickTimerRef.current = null
      }
      suppressClickRef.current = true
      const root = rootRef.current
      if (root) {
        try {
          root.setPointerCapture(pending.pointerId)
        } catch {
          // Pointer may have ended before capture.
        }
      }
      const theme = root?.closest('[data-theme]')?.getAttribute('data-theme') ?? undefined
      const motion = root?.closest('[data-motion]')?.getAttribute('data-motion') ?? undefined
      cachedRects = snapshotCellRects()
      const initialTarget = hitTestCached(cachedRects, pending.lastX, pending.lastY)
      const nextDrag: EventPointerDrag = {
        event: pending.event,
        targetDate: initialTarget,
        touch: pending.touch,
        theme,
        motion,
      }
      pointerDragRef.current = nextDrag
      setPointerDrag(nextDrag)
    }

    function cancel() {
      const active = pointerDragRef.current
      teardown()
      if (!active) return
      setPointerDrag(null)
      announce(`Move cancelled for ${active.event.title}`)
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickTimerRef.current = null
        suppressClickRef.current = false
      }, 0)
    }

    function finish() {
      const active = pointerDragRef.current
      teardown()
      if (!active) return
      const targetKey = active.targetDate
      setPointerDrag(null)
      if (targetKey && targetKey !== active.event.date) {
        const parsed = parseUtcDay(targetKey)
        if (parsed) {
          onEventMoveRef.current?.(active.event.id, targetKey)
          selectDay(targetKey, parsed, true)
          const full = formattersRef.current.full.format(parsed)
          announce(`${active.event.title} moved to ${full}`)
        }
      }
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickTimerRef.current = null
        suppressClickRef.current = false
      }, 0)
    }

    if (touch) {
      pending.timer = window.setTimeout(() => {
        pending.timer = null
        if (pendingDragRef.current === pending && !pending.active) activate()
      }, LONG_PRESS_MS)
    }

    const invalidateRects = () => {
      cachedRects = null
    }
    window.addEventListener('scroll', invalidateRects, { passive: true, capture: true, signal })
    window.addEventListener('resize', invalidateRects, { passive: true, signal })

    window.addEventListener(
      'pointermove',
      (moveEvent) => {
        if (moveEvent.pointerId !== pending.pointerId) return
        pending.lastX = moveEvent.clientX
        pending.lastY = moveEvent.clientY
        if (!pending.active) {
          const dist = Math.hypot(
            moveEvent.clientX - pending.startX,
            moveEvent.clientY - pending.startY
          )
          if (pending.touch) {
            if (dist >= TOUCH_TOLERANCE) teardown()
            return
          }
          if (dist < MOUSE_THRESHOLD) return
          activate()
        }
        // Hit-test cached rects BEFORE writing ghost transform (zero layout reads during drag).
        if (!cachedRects) cachedRects = snapshotCellRects()
        const hit = hitTestCached(cachedRects, moveEvent.clientX, moveEvent.clientY)
        if (ghostRef.current) {
          ghostRef.current.style.transform = `translate3d(${moveEvent.clientX - pending.grabX}px, ${moveEvent.clientY - pending.grabY}px, 0)`
        }
        if (pointerDragRef.current && hit !== pointerDragRef.current.targetDate) {
          setPointerDrag((prev) => (prev ? { ...prev, targetDate: hit } : null))
        }
      },
      { signal }
    )

    window.addEventListener(
      'touchmove',
      (moveEvent) => {
        if (pending.touch && pending.active) moveEvent.preventDefault()
      },
      { passive: false, signal }
    )

    window.addEventListener(
      'pointerup',
      (upEvent) => {
        if (upEvent.pointerId !== pending.pointerId) return
        if (pending.active) finish()
        else teardown()
      },
      { signal }
    )

    window.addEventListener(
      'pointercancel',
      (cancelEvent) => {
        if (cancelEvent.pointerId !== pending.pointerId) return
        if (pending.active) cancel()
        else teardown()
      },
      { signal }
    )

    window.addEventListener(
      'keydown',
      (keyEvent) => {
        if (keyEvent.key !== 'Escape' || !pending.active) return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        cancel()
      },
      { capture: true, signal }
    )

    window.addEventListener(
      'blur',
      () => {
        if (pending.active) cancel()
        else teardown()
      },
      { signal }
    )
  }

  function startKeyboardMove(ev: CalendarEvent, source: 'pill' | 'agenda') {
    if (!movable) return
    const origin = parseUtcDay(ev.date)
    if (!origin) return
    const originKey = formatIsoDay(origin)
    const originMonth = formatIsoMonth(origin)
    movingFocusRef.current = true
    if (originMonth !== activeMonthRef.current) changeMonth(originMonth)
    setCursorIso(originKey)
    pendingFocusRef.current = { kind: 'day', key: originKey }
    setKbMove({
      id: ev.id,
      title: ev.title,
      originDate: originKey,
      targetDate: originKey,
      source,
    })
    announce(
      `Moving ${ev.title}. Use arrow keys, Home, End, Page Up or Page Down to choose a day. Press Space or Enter to drop, Escape to cancel.`
    )
  }

  function handleDayKeyDown(
    e: ReactKeyboardEvent<HTMLButtonElement>,
    date: Date,
    key: string,
    colIndex: number
  ) {
    const activeMove = kbMoveRef.current

    if (activeMove) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        const origin = parseUtcDay(activeMove.originDate)
        movingFocusRef.current = true
        if (origin) {
          const originMonth = formatIsoMonth(origin)
          if (originMonth !== activeMonthRef.current) changeMonth(originMonth)
          setCursorIso(activeMove.originDate)
          const full = formattersRef.current.full.format(origin)
          announce(`Move cancelled. ${activeMove.title} remains on ${full}`)
        }
        pendingFocusRef.current = {
          kind: 'event',
          id: activeMove.id,
          source: activeMove.source,
          fallbackDay: activeMove.originDate,
        }
        setKbMove(null)
        return
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (e.repeat) return
        const target = parseUtcDay(key)
        movingFocusRef.current = true
        if (target) {
          const full = formattersRef.current.full.format(target)
          if (key !== activeMove.originDate) {
            onEventMoveRef.current?.(activeMove.id, key)
            announce(`${activeMove.title} moved to ${full}`)
          } else {
            announce(`${activeMove.title} kept on ${full}`)
          }
          selectDay(key, target, true)
        }
        pendingFocusRef.current = {
          kind: 'event',
          id: activeMove.id,
          source: activeMove.source,
          fallbackDay: key,
        }
        setKbMove(null)
        return
      }
    }

    if (e.altKey || e.ctrlKey || e.metaKey) return
    const rtl = e.currentTarget.matches(':dir(rtl)')
    let nextDate: Date | null = null

    if (e.key === 'ArrowLeft') nextDate = addUtcDays(date, rtl ? 1 : -1)
    else if (e.key === 'ArrowRight') nextDate = addUtcDays(date, rtl ? -1 : 1)
    else if (e.key === 'ArrowUp') nextDate = addUtcDays(date, -7)
    else if (e.key === 'ArrowDown') nextDate = addUtcDays(date, 7)
    else if (e.key === 'Home') nextDate = addUtcDays(date, -colIndex)
    else if (e.key === 'End') nextDate = addUtcDays(date, 6 - colIndex)
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const step = (e.key === 'PageDown' ? 1 : -1) * (e.shiftKey ? 12 : 1)
      nextDate = addUtcMonths(date, step)
    }

    if (!nextDate) return
    e.preventDefault()
    const year = nextDate.getUTCFullYear()
    if (year < 1 || year > 9999) return
    const nextKey = formatIsoDay(nextDate)
    const nextMonth = formatIsoMonth(nextDate)
    if (activeMove) movingFocusRef.current = true
    if (nextMonth !== activeMonthRef.current) changeMonth(nextMonth)
    setCursorIso(nextKey)
    pendingFocusRef.current = { kind: 'day', key: nextKey }
    if (activeMove) {
      setKbMove({ ...activeMove, targetDate: nextKey })
      const full = formattersRef.current.full.format(nextDate)
      announce(`${activeMove.title} to ${full}`)
    }
  }

  function stepMonth(by: number) {
    const target = makeUtcDate(parsedMonth.year, parsedMonth.monthIndex + by, 1)
    const year = target.getUTCFullYear()
    if (year < 1 || year > 9999) return
    const nextMonth = formatIsoMonth(target)
    changeMonth(nextMonth)
    setExpandedDay(null)
  }

  const agendaDayKey = expandedDay ?? selectedKey
  const agendaDate = parseUtcDay(agendaDayKey)
  const agendaEvents = agendaDayKey ? (eventsByDate.get(agendaDayKey) ?? []) : []
  const agendaTitle = agendaDate ? formatters.agenda.format(agendaDate) : 'No day selected'
  const agendaCountText = agendaDate
    ? agendaEvents.length === 0
      ? '0 events'
      : `${agendaEvents.length} ${agendaEvents.length === 1 ? 'event' : 'events'}`
    : ''

  return (
    <div
      ref={rootRef}
      className="iris ir-event-calendar"
      role="region"
      aria-label={label}
      data-dragging={pointerDrag ? 'true' : undefined}
      data-touch-dragging={pointerDrag?.touch ? 'true' : undefined}
    >
      {movable && (
        <span id={moveHelpId} className="ir-sr">
          {onEventSelect
            ? 'Press Enter to open, or Space to move to another day.'
            : 'Press Space to move to another day.'}
        </span>
      )}
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>

      <div className="ir-event-calendar-head">
        <ActionKey
          aria-label="Previous month"
          disabled={!canPrevMonth}
          onClick={() => stepMonth(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </ActionKey>
        <span id={monthHeadingId} className="ir-event-calendar-title" aria-live="polite">
          {monthTitle}
        </span>
        <ActionKey aria-label="Next month" disabled={!canNextMonth} onClick={() => stepMonth(1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </ActionKey>
      </div>

      <div
        className="ir-event-calendar-grid"
        role="grid"
        aria-labelledby={monthHeadingId}
        onBlur={(e) => {
          if (movingFocusRef.current || !kbMoveRef.current) return
          const next = e.relatedTarget as Node | null
          if (next && e.currentTarget.contains(next)) return
          const activeMove = kbMoveRef.current
          setKbMove(null)
          const origin = parseUtcDay(activeMove.originDate)
          if (origin) {
            const full = formattersRef.current.full.format(origin)
            announce(`Move cancelled. ${activeMove.title} remains on ${full}`)
          }
        }}
      >
        <div className="ir-event-calendar-weekdays" role="row">
          {weekdays.map((wd, i) => (
            <div key={i} className="ir-event-calendar-wd" role="columnheader">
              <span className="ir-sr">{wd.long}</span>
              <span className="ir-event-calendar-wd-short" aria-hidden="true">
                {wd.short}
              </span>
              <span className="ir-event-calendar-wd-narrow" aria-hidden="true">
                {wd.narrow}
              </span>
            </div>
          ))}
        </div>

        {weeks.map((week, wIdx) => (
          <div key={wIdx} className="ir-event-calendar-week" role="row">
            {week.map((date, colIdx) => {
              const key = formatIsoDay(date)
              const outside = date.getUTCMonth() !== parsedMonth.monthIndex
              const isSelected = key === selectedKey
              const isToday = Boolean(todayKey && key === todayKey)
              const isActive = key === activeDayKey
              const dayEvents = eventsByDate.get(key) ?? []
              const visiblePills = dayEvents.slice(0, 2)
              const overflowCount = dayEvents.length - visiblePills.length
              const isDropTarget =
                pointerDrag?.targetDate === key || kbMove?.targetDate === key

              const fullDateLabel = fullDateByKey.get(key) ?? key
              const dayAriaLabel =
                dayEvents.length > 0
                  ? `${fullDateLabel}, ${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`
                  : fullDateLabel

              return (
                <div
                  key={key}
                  ref={(el) => {
                    if (el) cellRefs.current.set(key, el)
                    else cellRefs.current.delete(key)
                  }}
                  className="ir-event-calendar-cell"
                  role="gridcell"
                  aria-selected={isSelected}
                  data-date={key}
                  data-outside={outside || undefined}
                  data-selected={isSelected || undefined}
                  data-today={isToday || undefined}
                  data-drop-target={isDropTarget || undefined}
                  onClick={(e) => {
                    if (e.target !== e.currentTarget) return
                    selectDay(key, date)
                  }}
                >
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) dayRefs.current.set(key, el)
                      else dayRefs.current.delete(key)
                    }}
                    className="ir-event-calendar-day"
                    tabIndex={isActive ? 0 : -1}
                    aria-label={dayAriaLabel}
                    aria-pressed={isSelected}
                    aria-current={isToday ? 'date' : undefined}
                    data-today={isToday || undefined}
                    {...pressFeedback}
                    onClick={() => {
                      const activeMove = kbMoveRef.current
                      if (activeMove) {
                        const full = fullDateByKey.get(key) ?? formattersRef.current.full.format(date)
                        if (key !== activeMove.originDate) {
                          onEventMoveRef.current?.(activeMove.id, key)
                          announce(`${activeMove.title} moved to ${full}`)
                        } else {
                          announce(`${activeMove.title} kept on ${full}`)
                        }
                        selectDay(key, date, true)
                        setKbMove(null)
                        return
                      }
                      selectDay(key, date)
                    }}
                    onKeyDown={(e) => handleDayKeyDown(e, date, key, colIdx)}
                  >
                    <span className="ir-contact">
                      <span>{date.getUTCDate()}</span>
                      {dayEvents.length > 0 && (
                        <span className="ir-event-calendar-dots" aria-hidden="true">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <i
                              key={ev.id}
                              className={ev.tone ? 'ir-tone' : undefined}
                              data-tone={ev.tone}
                              data-muted={ev.muted || undefined}
                            />
                          ))}
                        </span>
                      )}
                    </span>
                  </button>

                  {dayEvents.length > 0 && (
                    <div className="ir-event-calendar-items">
                      {visiblePills.map((ev) => {
                        const pillLabel = ev.time ? `${ev.title}, ${ev.time}` : ev.title
                        return (
                          <button
                            type="button"
                            key={ev.id}
                            ref={(el) => {
                              if (el) pillRefs.current.set(ev.id, el)
                              else pillRefs.current.delete(ev.id)
                            }}
                            className="ir-event-calendar-pill"
                            aria-label={pillLabel}
                            aria-describedby={movable ? moveHelpId : undefined}
                            data-muted={ev.muted || undefined}
                            data-movable={movable || undefined}
                            data-dragging-source={pointerDrag?.event.id === ev.id || undefined}
                            data-moving={kbMove?.id === ev.id || undefined}
                            {...pressFeedback}
                            onPointerDown={(e) => startEventPointerDrag(e, ev)}
                            onKeyDown={(e) => {
                              if (movable && e.key === ' ') {
                                e.preventDefault()
                                if (!e.repeat) startKeyboardMove(ev, 'pill')
                              }
                            }}
                            onClick={() => {
                              if (suppressClickRef.current || kbMoveRef.current) return
                              selectDay(key, date, true)
                              onEventSelect?.(ev.id)
                            }}
                          >
                            <span className="ir-contact">
                              {ev.tone && (
                                <span
                                  className="ir-event-calendar-marker ir-tone"
                                  data-tone={ev.tone}
                                  aria-hidden="true"
                                />
                              )}
                              {ev.icon && (
                                <span className="ir-event-calendar-pill-icon" aria-hidden="true">
                                  {ev.icon}
                                </span>
                              )}
                              <span className="ir-cut">{ev.title}</span>
                            </span>
                          </button>
                        )
                      })}
                      {overflowCount > 0 && (
                        <button
                          type="button"
                          {...pressFeedback}
                          className="ir-event-calendar-more"
                          aria-expanded={expandedDay === key}
                          aria-label={`Show ${overflowCount} more ${overflowCount === 1 ? 'event' : 'events'} on ${fullDateLabel}`}
                          onClick={() => {
                            selectDay(key, date, true)
                            setExpandedDay((prev) => (prev === key ? null : key))
                          }}
                        >
                          <span className="ir-contact">+{overflowCount}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {kbMove && (
        <div className="ir-event-calendar-move-bar" aria-hidden="true">
          <span className="ir-cut">Moving {kbMove.title}</span>
          <small>Arrows · Space · Esc</small>
        </div>
      )}

      <div
        className="ir-event-calendar-agenda"
        data-expanded={expandedDay !== null || undefined}
      >
        <div className="ir-event-calendar-agenda-head">
          <span className="ir-event-calendar-agenda-date">{agendaTitle}</span>
          <span className="ir-event-calendar-agenda-meta">
            {agendaCountText && <span>{agendaCountText}</span>}
            {expandedDay !== null && (
              <button
                type="button"
                className="ir-close ir-event-calendar-agenda-close"
                aria-label="Close day events"
                {...pressFeedback}
                onClick={() => setExpandedDay(null)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </span>
        </div>

        {agendaDate ? (
          agendaEvents.length > 0 ? (
            <ul className="ir-event-calendar-agenda-list" aria-label={`Events on ${agendaTitle}`}>
              {agendaEvents.map((ev) => {
                const itemLabel = ev.time ? `${ev.title}, ${ev.time}` : ev.title
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) agendaRefs.current.set(ev.id, el)
                        else agendaRefs.current.delete(ev.id)
                      }}
                      className="ir-event-calendar-agenda-item"
                      aria-label={itemLabel}
                      aria-describedby={movable ? moveHelpId : undefined}
                      data-muted={ev.muted || undefined}
                      data-movable={movable || undefined}
                      data-dragging-source={pointerDrag?.event.id === ev.id || undefined}
                      data-moving={kbMove?.id === ev.id || undefined}
                      {...pressFeedback}
                      onPointerDown={(e) => startEventPointerDrag(e, ev)}
                      onKeyDown={(e) => {
                        if (movable && e.key === ' ') {
                          e.preventDefault()
                          if (!e.repeat) startKeyboardMove(ev, 'agenda')
                        }
                      }}
                      onClick={() => {
                        if (suppressClickRef.current || kbMoveRef.current) return
                        onEventSelect?.(ev.id)
                      }}
                    >
                      <span className="ir-contact">
                        <span className="ir-event-calendar-agenda-main">
                          {ev.tone && (
                            <span
                              className="ir-event-calendar-marker ir-tone"
                              data-tone={ev.tone}
                              aria-hidden="true"
                            />
                          )}
                          {ev.icon && (
                            <span className="ir-event-calendar-agenda-icon" aria-hidden="true">
                              {ev.icon}
                            </span>
                          )}
                          <span className="ir-cut">{ev.title}</span>
                        </span>
                        {ev.time && <span className="ir-event-calendar-agenda-time">{ev.time}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="ir-event-calendar-agenda-empty">No events scheduled</p>
          )
        ) : (
          <p className="ir-event-calendar-agenda-empty">Select a day to see events</p>
        )}
      </div>

      {pointerDrag &&
        createPortal(
          <div
            ref={ghostRef}
            className="iris ir-event-calendar-ghost"
            data-theme={pointerDrag.theme}
            data-motion={pointerDrag.motion}
            aria-hidden="true"
          >
            <div className="ir-event-calendar-ghost-pill">
              {pointerDrag.event.tone && (
                <span
                  className="ir-event-calendar-marker ir-tone"
                  data-tone={pointerDrag.event.tone}
                />
              )}
              {pointerDrag.event.icon && (
                <span className="ir-event-calendar-pill-icon">{pointerDrag.event.icon}</span>
              )}
              <span className="ir-cut">{pointerDrag.event.title}</span>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
