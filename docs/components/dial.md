# Dial

Adjust a bounded value along a rotary arc.

## Usage

```tsx
import { Dial } from '@desolium/iris'

export function Example() {
  return <Dial label="Gain" min={-24} max={24} defaultValue={6} unit="dB" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control. |
| `value` | `number` | — | Controlled selection. |
| `defaultValue` | `number` | `min` | Initial uncontrolled value. |
| `onValueChange` | `(value: number) => void` | — | Receives the next value. |
| `min` | `number` | `0` | Lowest value. |
| `max` | `number` | `100` | Upper limit. |
| `step` | `number` | `1` | Size of each increment. |
| `unit` | `string` | — | Suffix for the displayed value. |
| `name` | `string` | — | Form field name. |
| `disabled` | `boolean` | `false` | Blocks changes. |

## Keyboard and accessibility

The dial wraps a native range input with the control's label and formatted `aria-valuetext`. Arrow keys adjust by one step, PageUp and PageDown take larger steps, and Home and End jump to `min` and `max`. Pointer drags clamp cleanly across the open gap at the bottom of the arc so values hold their nearest endpoint instead of wrapping, and reaching either bound strengthens the readout weight and announces the limit once in a polite live region.

## Motion

The illuminated ticks, indicator dot and numeric readout track the pointer directly with no easing. Reaching `min` or `max` nudges the readout slightly toward that end and gathers a brief misty glow around the dial face once per collision. Dragging or keyboard focus raises a quiet misty halo around the dial face that stays static at rest and clears in reduced motion.

## Related

[XY pad](/components/xy-pad) · [Range slider](/components/range-slider)
