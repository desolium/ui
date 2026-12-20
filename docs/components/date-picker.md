# Date picker

Choose a calendar day without converting between time zones.

## Usage

```tsx
import { DatePicker } from '@desolium/iris'

export function Example() {
  return (
    <DatePicker
      label="Release date"
      defaultValue="2026-10-12"
      min="2018-01-01"
      max="2032-12-31"
    />
  )
}
```

Dates use local `YYYY-MM-DD` strings so selecting a day never shifts across time zones.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control and calendar popover. |
| `value` | `string` | — | Controlled local date in `YYYY-MM-DD` format. |
| `defaultValue` | `string` | — | Initial uncontrolled value. |
| `onValueChange` | `(value: string) => void` | — | Receives the next `YYYY-MM-DD` date. |
| `min` | `string` | — | Earliest selectable local date in `YYYY-MM-DD` format. |
| `max` | `string` | — | Latest selectable local date in `YYYY-MM-DD` format. |
| `placeholder` | `string` | `'Choose date'` | Shown in the trigger when no date is selected. |
| `locale` | `string` | `'en-US'` | Locale used for month headings, weekday initials and formatted dates. |
| `name` | `string` | — | Hidden form field name. |
| `disabled` | `boolean` | `false` | Blocks opening the calendar and changing the value. |

## Keyboard and accessibility

Press Enter or Space on the trigger to open the calendar with focus on the selected day. Arrow keys move by day or week, respecting right-to-left layouts. Home and End reach the first and last day of the row. Page Up and Page Down change month, and holding Shift changes year. Press the month title to choose from twelve months, and press it again to choose from twelve years. In those views arrow keys move between cells, Page Up and Page Down turn the page, and Enter or Space goes back one level until the days return. Using the Previous and Next month buttons keeps focus on that button rather than pulling it into the grid. Pressing a day outside `min` or `max`, or paging past the allowed bounds, shows the active limit inside the calendar and announces it once per collision in a polite live region. Enter or Space confirms the focused day, announces the selection, closes the calendar and returns focus to the trigger. Escape closes without changing the value.

## Motion

The trigger softens its label and icon on press while keeping its border steady, and gathers a brief glow when a date is confirmed. The calendar popover resolves from 6 px of blur over 220 ms and keeps a stable six-row grid while incoming months, years and pages of years slide slightly in the direction of travel and resolve over 120 ms. The month and year views take the same space as the days, so the panel never resizes. Pressing a blocked day or paging past a bound answers with a short sideways refusal while displaying the limit in words. Reduced motion skips popover blur, month travel and refusal motion while keeping the visible limit note and announcements intact.

## Related

[Date range picker](/components/date-range-picker) · [Time field](/components/time-field)
