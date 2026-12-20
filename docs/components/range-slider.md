# Range slider

Select a lower and upper bound on a shared track.

## Usage

```tsx
import { RangeSlider } from '@desolium/iris'

export function Example() {
  return <RangeSlider label="Exposure range" unit="%" defaultValue={[20, 78]} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control group and both thumbs. |
| `value` | `Point` | — | Lower and upper endpoints. |
| `defaultValue` | `Point` | `[min, max]` | Initial uncontrolled value. |
| `onValueChange` | `(value: Point) => void` | — | Receives the next value. |
| `min` | `number` | `0` | Lowest value. |
| `max` | `number` | `100` | Upper limit. |
| `step` | `number` | `1` | Size of each increment. |
| `unit` | `string` | — | Suffix for the displayed values. |
| `disabled` | `boolean` | `false` | Blocks changes. |
| `name` | `string` | — | Form field name. |

## Keyboard and accessibility

Tab moves independently to the minimum and maximum thumbs, each labeled with the control name and announcing its formatted `aria-valuetext`. Arrow keys adjust the focused endpoint by one step, PageUp and PageDown take larger steps, and Home and End move to the track limits without crossing the opposite bound. Reaching `min`, `max` or bringing both grips together raises the readout contrast and speaks once in a polite live region.

## Motion

Both grips, the active interval segment and the tabular readout follow pointer and keyboard changes immediately without moving either thumb off the pointer. Reaching `min` or `max` leans the track briefly toward that end while popping the readout, and bringing both grips together sends a soft misty glow along the track once per collision; reduced motion skips those animations while keeping the stronger readout contrast.

## Related

[Dial](/components/dial) · [XY pad](/components/xy-pad)
