# Time field

Edit hours and minutes separately using 24-hour time.

## Usage

```tsx
import { TimeField } from '@desolium/iris'

export function Example() {
  return <TimeField label="Start time" defaultValue="09:45" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the group and each numeric segment. |
| `value` | `string` | — | Controlled 24-hour time in `HH:mm` format. |
| `defaultValue` | `string` | `'00:00'` | Initial uncontrolled value. |
| `onValueChange` | `(value: string) => void` | — | Receives the next `HH:mm` value. |
| `name` | `string` | — | Hidden form field name. |
| `disabled` | `boolean` | `false` | Blocks editing and dims the control. |

## Keyboard and accessibility

Hours and minutes are exposed as labeled spinbuttons inside a named group (`aria-valuenow`, `aria-valuetext`, `aria-valuemin` and `aria-valuemax`). Use Tab or Left and Right arrows to move between segments, or type `:` from hours to commit and advance to minutes. Typing two digits, or a first digit that cannot start a larger pair, commits and advances automatically, and pasting an `HH:mm` time updates both segments at once. Entering an impossible digit, pasting an out-of-range time or typing a non-numeric character keeps the previous value, shows the allowed range (`00 to 23` for hours or `00 to 59` for minutes) beside the field with a dashed border and `aria-describedby` association, and announces it once per collision in a polite live region. Up and Down step by one, Page Up and Page Down step by 4 hours or 15 minutes, and Home and End jump to the limits. Press Enter to commit an in-progress edit, Backspace on empty minutes to return to hours, and Escape to discard a draft without closing a surrounding dialog.

## Motion

Typed digits and the caret stay sharp while the field border and focus halo transition smoothly over 120 ms. An impossible digit answers with a short sideways refusal on the time box, completing hours gives the committed segment a subtle pop as focus advances, and completing minutes gathers a brief glow around the field. Reduced motion skips refusal, pop, glow and border transitions while keeping the dashed contour and range note visible.

## Related

[Date picker](/components/date-picker) · [Date range picker](/components/date-range-picker)
