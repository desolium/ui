# XY pad

Position a point on two normalized axes.

## Usage

```tsx
import { XYPad } from '@desolium/iris'

export function Example() {
  return <XYPad label="Light source" defaultValue={[0.68, 0.72]} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control. |
| `value` | `Point` | — | Normalized horizontal and vertical position (`[x, y]`, 0–1). |
| `defaultValue` | `Point` | `[0.5, 0.5]` | Initial uncontrolled value. |
| `onValueChange` | `(value: Point) => void` | — | Receives the next value. |
| `disabled` | `boolean` | `false` | Blocks changes. |

## Keyboard and accessibility

The pad exposes a named group containing two hidden range inputs for the X and Y axes (`0` to `1` in `0.01` increments). Tab moves from the X slider to the Y slider and highlights the active crosshair axis. Arrow keys adjust the focused axis in 0.01 steps, and Home and End jump to 0 and 1. Touching any boundary highlights that edge of the frame and announces the wall or corner once through a polite live region.

## Motion

The crosshair lines, marker dot and tabular readout track both axes directly without easing. Touching a boundary gathers a brief misty glow around the stationary pad and leans the coordinate readout toward that wall once per collision, keeping the marker locked under the pointer. Reduced motion removes the glow and nudge while preserving the highlighted boundary edge and stronger readout contrast.

## Related

[Dial](/components/dial) · [Range slider](/components/range-slider)
