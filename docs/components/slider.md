# Slider

Fine-tune a value and read the result while you drag.

## Usage

```tsx
import { Slider } from '@desolium/iris'

export function Example() {
  return (
    <div style={{ maxWidth: 312, marginInline: 'auto' }}>
      <Slider label="Intensity" defaultValue={64} unit="%" />
    </div>
  )
}
```

Set `min` below `max`. Use a range divisible by `step` to make both endpoints reachable. The thumb, fill and readout use the nearest allowed step, including for an initial value between steps. In controlled use, update `value` immediately and defer only expensive downstream work.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `value` | `number` | — | Controlled value. |
| `defaultValue` | `number` | min | Initial value when uncontrolled. |
| `min` | `number` | 0 | Lowest permitted value. |
| `max` | `number` | 100 | Largest permitted value. |
| `step` | `number` | 1 | Positive increment. |
| `unit` | `string` | — | Suffix appended to the displayed and spoken value. |
| `onValueChange` | `(value: number) => void` | — | Receives a number during input. |
| `disabled` | `boolean` | false | Blocks interaction. |
| `name` | `string` | — | Name used when submitting a form. |

## Keyboard and accessibility

Arrow keys change the value by one step along the reading direction (reversing horizontally in RTL). Page Up and Page Down make larger steps, and Home and End jump to `min` and `max`. Clicking the visible label focuses the range input, and `aria-valuetext` pairs the numeric value with `unit`. Reaching or pushing against either end announces the bound once per collision through a polite live region.

## Motion

Touch, pointer and keyboard adjustments briefly soften a highlight behind the grip. It sharpens during a hold. The native thumb, fill and readout stay sharp and move together without easing, including when you reverse direction. Reaching either end, or pushing against a resting bound, gathers a brief monochrome light at that track end and pops the readout once per collision while strengthening its border; reduced motion keeps the stronger readout and solid highlight without motion.

## Related

[Scrub field](/components/scrub-field) · [Text field](/components/text-field) · [Progress](/components/progress)
