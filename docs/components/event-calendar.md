# Event calendar

Browse scheduled items in a monthly grid and move them to another day.

## Usage

```tsx
import { useState } from 'react'
import { EventCalendar, type CalendarEvent } from '@desolium/iris'

const initialEvents: CalendarEvent[] = [
  { id: 'review', title: 'Design review', date: '2026-10-06', time: '10:00', tone: 'info' },
  { id: 'cutoff', title: 'Release cutoff', date: '2026-10-14', time: '14:00', tone: 'caution' },
  { id: 'qa', title: 'QA sign-off', date: '2026-10-14', time: '16:30' },
  { id: 'notes', title: 'Archive notes', date: '2026-10-14', time: '18:00', muted: true },
  { id: 'sync', title: 'Team sync', date: '2026-10-22', time: '11:00' },
]

export function Example() {
  const [events, setEvents] = useState(initialEvents)

  return (
    <EventCalendar
      label="Release schedule"
      events={events}
      defaultMonth="2026-10"
      defaultValue="2026-10-06"
      today="2026-10-12"
      onEventMove={(id, date) =>
        setEvents((list) => list.map((item) => (item.id === id ? { ...item, date } : item)))
      }
    />
  )
}
```

At 480 px and wider, each day shows up to two event titles and a `+N` toggle for overflow items. Below 480 px, a container query switches the grid to compact dots and lists the selected day's events underneath. All date calculations use UTC arithmetic so daylight saving transitions never shift a day. Supply `today` from your application to keep server and client renders identical. Pass an optional `tone` (`'info' | 'positive' | 'caution' | 'critical'`) on an event to color its dot and a thin marker before its title while keeping text neutral.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the calendar region. |
| `events` | `readonly CalendarEvent[]` | Required | Scheduled items with `{ id, title, date, time?, icon?, muted?, tone? }`. |
| `month` | `string` | — | Controlled visible month in `YYYY-MM` format. |
| `defaultMonth` | `string` | — | Initial visible month in `YYYY-MM` format. |
| `onMonthChange` | `(month: string) => void` | — | Receives the next `YYYY-MM` month string. |
| `value` | `string` | — | Controlled selected day in `YYYY-MM-DD` format. |
| `defaultValue` | `string` | — | Initial selected day in `YYYY-MM-DD` format. |
| `onValueChange` | `(value: string) => void` | — | Receives the next `YYYY-MM-DD` selected day. |
| `onEventSelect` | `(id: string) => void` | — | Called when an event is clicked or activated with Enter. |
| `onEventMove` | `(id: string, date: string) => void` | — | Enables pointer dragging and keyboard moving of events to another day. |
| `today` | `string` | — | Highlighted `YYYY-MM-DD` date supplied by the caller for stable SSR. |
| `weekStartsOn` | `0 \| 1` | `1` | First day of the week: `0` for Sunday, `1` for Monday. |
| `locale` | `string` | `en-US` | Locale used for month headings, weekday labels and date announcements. |

## Keyboard and accessibility

The calendar renders a labelled grid with column headers for each weekday and roving focus across day buttons. Arrow keys move by day or week (respecting right-to-left layouts), Home and End jump to the first and last day of the row, and Page Up and Page Down step by month (or by year with Shift). Previous and Next month buttons keep focus on themselves. Enter or Space on a day selects it and announces the date and event count in a polite live region. When `onEventMove` is provided, pressing Space on a focused event enters move mode on the grid so arrows, Home, End, Page Up and Page Down choose the target day, Space or Enter drops the event, and Escape cancels and returns focus. On touch screens, a short long press starts event dragging so scrolling stays intact.

## Motion

Day buttons, month controls and event pills use standard press feedback while keeping the grid still at rest. While dragging an event with a pointer, the lifted pill follows the pointer directly with no transition and highlights the hovered day cell with a soft radial wash. Reduced motion (`data-motion="reduced"` or `prefers-reduced-motion: reduce`) removes press blur and state transitions while keeping drag tracking and drop highlights responsive.

## Related

[Date picker](/components/date-picker) · [Board](/components/board)
