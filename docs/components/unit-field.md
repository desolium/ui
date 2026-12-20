# Unit field

Enter a numeric measurement paired with an inline unit switcher and optional `auto` keyword.

## Usage

```tsx
import { useState } from 'react'
import { UnitField, type UnitOption, type UnitValue } from '@desolium/iris'

const lengthUnits: UnitOption[] = [
  { value: 'px', min: 0, max: 1920, step: 1 },
  { value: '%', min: 0, max: 100, step: 1 },
  { value: 'rem', min: 0, max: 64, step: 0.25 },
  { value: 'em', min: 0, max: 64, step: 0.25 },
]

export function Example() {
  const [width, setWidth] = useState<UnitValue>({ amount: 320, unit: 'px' })
  const [delay, setDelay] = useState<UnitValue>({ amount: 240, unit: 'ms' })

  return (
    <div
      className="iris"
      role="group"
      aria-label="Layout measurements"
      style={{ display: 'grid', gap: 16, width: '100%' }}
    >
      <UnitField
        label="Container width"
        value={width}
        onValueChange={setWidth}
        units={lengthUnits}
        allowAuto
        hint="Drag the label to scrub, or type a value with a unit such as 50% or auto."
      />
      <UnitField
        label="Transition delay"
        size="small"
        value={delay}
        onValueChange={setDelay}
        units={[
          { value: 'ms', min: 0, max: 5000, step: 10 },
          { value: 's', min: 0, max: 5, step: 0.1 },
        ]}
      />
    </div>
  )
}
```

Use `UnitField` for CSS dimensions, spacing, durations or angles where both the number and its unit belong together. Typing a number with a known unit suffix such as `2.5rem` updates both the value and active unit on commit.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Persistent field label and accessible name; also acts as a horizontal scrub handle when `scrub` is enabled. |
| `value` | `UnitValue` | — | Controlled `{ amount: number \| null; unit: string }` value. |
| `defaultValue` | `UnitValue` | `{ amount: 0, unit: units[0] }` | Initial uncontrolled value, clamped to the active unit bounds. |
| `onValueChange` | `(value: UnitValue) => void` | — | Called whenever the amount or unit changes through typing, stepping, scrubbing or the unit menu. |
| `units` | `readonly (string \| UnitOption)[]` | `['px', '%', 'rem', 'em']` | Available units, optionally overriding `label`, `min`, `max` and `step` per unit. |
| `min` | `number` | — | Default lower bound when a unit does not specify its own `min`. |
| `max` | `number` | — | Default upper bound when a unit does not specify its own `max`. |
| `step` | `number` | `1` | Base increment for arrow stepping and label scrubbing. |
| `allowAuto` | `boolean` | `false` | Allows `{ amount: null }` via typing `auto`, clearing the input or picking `auto` in the unit menu. |
| `scrub` | `boolean` | `true` | Enables horizontal drag scrubbing on the field label. |
| `size` | `ControlSize` | `'medium'` | `'medium'` renders a 40 px form field; `'small'` renders a 32 px compact field. |
| `placeholder` | `string` | — | Placeholder shown when the text input is empty. |
| `hint` | `string` | — | Supporting note displayed beneath the field. |
| `error` | `string` | — | Replaces the hint, switches the field border to dashed and sets `aria-invalid`. |
| `id` | `string` | Generated | Explicit ID connecting the label, input and description note. |
| `name` | `string` | — | Emits a hidden form input carrying the combined value (for example `320px` or `auto`). |
| `disabled` | `boolean` | `false` | Blocks typing, scrubbing, stepping and unit switching. |
| `readOnly` | `boolean` | `false` | Keeps the value focusable and selectable while blocking edits and unit changes. |
| `className` | `string` | — | Additional class name on the outer field wrapper. |

## Keyboard and accessibility

The numeric input exposes `role="spinbutton"` with `aria-valuenow`, optional `aria-valuemin` and `aria-valuemax`, `aria-valuetext` (including the unit or `auto`), and `aria-describedby` linked to the hint or error note. Press Up or Down arrows to step by `step` (10× with Shift, 0.1× with Alt), Page Up or Page Down for 10× steps, and Home or End to jump to finite bounds when not mid-edit. Enter commits a typed draft and Escape discards an in-progress draft without closing a surrounding dialog. Tab moves between the numeric input and the inline unit menu trigger, which opens with Enter, Space or Arrow keys and closes on Escape. Pressing Escape while dragging the label restores the value from before the drag. Limit collisions and restored invalid inputs are announced once per event through a polite status region.

## Motion

Focus lights the outer field contour with a single edge and soft halo while keeping typed figures and the caret sharp. Scrubbing updates the readout on every pointer event with zero easing; pushing past `min` or `max` leans the field 3 px toward the blocked side and briefly marks that inner edge, while an invalid commit or newly appearing `error` answers with a short sideways refusal. The inline unit trigger compresses softly on press and rotates its chevron as the floating menu resolves from 6 px of blur over 220 ms. Reduced motion skips leaning, refusal, chevron rotation, press softening and menu blur while preserving direct tracking, edge indicators and status announcements.

## Related

[Scrub field](/components/scrub-field) · [Number stepper](/components/number-stepper) · [Text field](/components/text-field)
