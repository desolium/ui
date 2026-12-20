# Date range picker

Pick a start and an end date from one calendar.

## Usage

```tsx
import { DateRangePicker } from '@desolium/iris'

export function Example() {
  return (
    <DateRangePicker
      label="Sprint"
      defaultValue={{ start: '2026-10-12', end: '2026-10-18' }}
      min="2024-01-01"
      max="2028-12-31"
      presets={[
        { label: '7 days', start: '2026-10-12', end: '2026-10-18' },
        { label: '2 weeks', start: '2026-10-12', end: '2026-10-25' },
        { label: 'October', start: '2026-10-01', end: '2026-10-31' },
      ]}
    />
  )
}
```

The trigger opens a single month calendar. The first press sets the start date, moving the pointer or arrow keys previews the span, and the second press commits the range and closes the panel. Picking an earlier day swaps the two ends.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the trigger and calendar popover. |
| `value` | `DateRange` | — | Controlled `{ start, end }` value with `YYYY-MM-DD` strings. |
| `defaultValue` | `DateRange` | `{ start: '', end: '' }` | Initial uncontrolled range. |
| `onValueChange` | `(value: DateRange) => void` | — | Receives the ordered `{ start, end }` range when confirmed. |
| `min` | `string` | — | Earliest selectable local date in `YYYY-MM-DD` format. |
| `max` | `string` | — | Latest selectable local date in `YYYY-MM-DD` format. |
| `placeholder` | `string` | `'Choose dates'` | Shown in the trigger before a range is picked. |
| `presets` | `readonly DateRangePreset[]` | — | Optional shortcut buttons `{ label, start, end }` below the calendar. |
| `locale` | `string` | `'en-US'` | Locale used for month headings, weekday initials and formatted dates. |
| `name` | `string` | — | Hidden form field name submitting `start/end`. |
| `disabled` | `boolean` | `false` | Blocks opening the calendar and changing the range. |

## Keyboard and accessibility

Press Enter or Space on the trigger to open the calendar with focus on the start date. Arrow keys move by day or week, respecting right-to-left layouts. Home and End jump to the start or end of the current week. Page Up and Page Down move by one month, and holding Shift moves by one year. Press the month title to choose from twelve months, and press it again to choose from twelve years. An unfinished range survives the change of view. Press Enter or Space once to anchor the start date, move to preview the span, and press Enter or Space again to confirm. Pressing a day or preset outside `min` or `max`, or paging past a bound, shows the limit in the footer row and announces it once per collision. Tab moves from the calendar grid to any preset buttons, and Shift+Tab moves to the month buttons. Escape cancels an unfinished selection, closes the calendar and returns focus to the trigger. A polite live region announces the anchor date, reached limits and the final range.

## Motion

The trigger softens its label and icon on press while keeping its border sharp. The calendar popover resolves from 6 px of blur over 220 ms, and changing months slides the days slightly in the direction of travel with a 120 ms resolve while blocked days or month limits answer with a short sideways refusal. Completing a range commits immediately while a soft light sweeps once across the chosen days from start to end before the panel closes and the trigger settles with a brief glow. Reduced motion closes immediately on completion and disables travel, blur and sweep motion while keeping the visible status and limit wording intact.

## Related

[Date picker](/components/date-picker) · [Time field](/components/time-field)
