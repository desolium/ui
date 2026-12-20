# Duration field

Edit elapsed durations and frame-accurate timecodes as segmented numeric fields stored in seconds.

## Usage

```tsx
import { useState } from 'react'
import { DurationField } from '@desolium/iris'

export function Example() {
  const [clip, setClip] = useState(142.5)
  const [intro, setIntro] = useState(492)

  return (
    <div
      className="iris"
      role="group"
      aria-label="Timeline durations"
      style={{ display: 'grid', gap: 16, width: '100%' }}
    >
      <DurationField
        label="Clip timecode"
        format="mm:ss:ff"
        fps={24}
        value={clip}
        onValueChange={setClip}
        max={600}
        hint="Type digits to auto-advance, or paste a timecode such as 03:15:12."
      />
      <DurationField
        label="Chapter length"
        format="hh:mm:ss"
        size="small"
        value={intro}
        onValueChange={setIntro}
        max={7200}
      />
    </div>
  )
}
```

Unlike [Time field](/components/time-field), which represents a 24-hour wall clock that wraps at midnight, `DurationField` represents a numeric elapsed length in seconds with natural carry and borrow across segments and strict clamping at `min` and `max`.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Persistent field label and group name for every numeric segment. |
| `value` | `number` | — | Controlled duration in total seconds (fractional seconds convert to frames in `:ff` formats). |
| `defaultValue` | `number` | `min` (`0`) | Initial uncontrolled duration in seconds. |
| `onValueChange` | `(value: number) => void` | — | Called with the next duration in seconds on each committed digit, step or paste. |
| `format` | `'hh:mm:ss' \| 'mm:ss' \| 'mm:ss:ff' \| 'hh:mm:ss:ff'` | `'hh:mm:ss'` | Segments rendered inside the field. |
| `fps` | `number` | `30` | Frame rate used for frame-based formats (`mm:ss:ff` and `hh:mm:ss:ff`). |
| `min` | `number` | `0` | Lower bound in seconds. |
| `max` | `number` | Format ceiling | Upper bound in seconds; expands the leading segment width automatically for large ranges. |
| `size` | `ControlSize` | `'medium'` | `'medium'` renders a 40 px form field; `'small'` renders a 32 px compact field. |
| `hint` | `string` | — | Supporting text below the field. |
| `error` | `string` | — | Replaces the hint, switches the border to dashed and sets `aria-invalid`. |
| `id` | `string` | Generated | Base ID applied to the label, segments and note. |
| `name` | `string` | — | Emits a hidden form input carrying the duration in seconds. |
| `disabled` | `boolean` | `false` | Blocks segment editing, stepping and pasting. |
| `readOnly` | `boolean` | `false` | Keeps segments focusable and selectable while blocking edits. |
| `className` | `string` | — | Additional class name on the outer wrapper. |

## Keyboard and accessibility

Each segment renders as a labeled `role="spinbutton"` inside a named `role="group"` with `aria-valuenow`, `aria-valuetext`, `aria-valuemin` and `aria-valuemax`. Move between segments with Tab, Left and Right arrows, or type `:`, `;` or `.` to commit and advance. Typing the full width of a segment, or a leading digit that cannot begin a larger valid number, commits and advances automatically. Press Up or Down arrows to step that segment (carrying and borrowing across neighboring segments), hold Shift or press Page Up / Page Down for 10× steps, and press Home or End to jump to `min` or `max`. Backspace on an empty draft moves back to the previous segment, Enter commits an in-progress draft, and Escape restores the segment without closing a surrounding dialog. Pasting a formatted duration (`01:20:05`) or raw seconds parses and clamps the whole value at once.

## Motion

Focus lights the outer field border with a single edge and soft halo while highlighting only the active segment pill and keeping tabular digits sharp. Completing an intermediate segment gives it a brief pop as focus advances; completing the final segment or pasting a valid duration gathers a quiet glow around the field. Stepping past `min` or `max` leans the field 3 px toward the blocked side and marks that inner edge once per collision, while an impossible digit or invalid paste answers with a short horizontal refusal. Reduced motion skips popping, glowing, leaning and refusing while keeping segment highlights, inner edge marks and live announcements.

## Related

[Time field](/components/time-field) · [Unit field](/components/unit-field) · [Transport](/components/transport)
