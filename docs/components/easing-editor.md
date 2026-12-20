# Easing editor

Shape a cubic Bézier timing curve using two control points.

## Usage

```tsx
import { EasingEditor } from '@desolium/iris'

export function Example() {
  return <EasingEditor label="Transition" defaultValue={[0.22, 0.7, 0.32, 1]} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control group. |
| `value` | `Curve` | — | Two pairs of normalized X and Y coordinates (`[x1, y1, x2, y2]`). |
| `defaultValue` | `Curve` | `[0.25, 0.1, 0.25, 1]` | Initial uncontrolled value. |
| `onValueChange` | `(value: Curve) => void` | — | Receives the next curve tuple. |
| `disabled` | `boolean` | `false` | Blocks dragging and keyboard edits. |

## Keyboard and accessibility

Tab between the Start and End handle buttons; each announces its current X and Y coordinates and links to keyboard instructions through `aria-describedby`. Arrow keys move the focused handle by `0.01` along either axis, Shift with arrows moves by `0.10`, and Enter or Space resets that handle to its default anchor.

## Motion

The Bézier curve, tangent guides, handle dots and tabular coordinate readout update on every pointer move without easing. Hovering, focusing or dragging raises a subtle misty glow around the active handle and canvas frame, which turns off in reduced motion.

## Related

[XY pad](/components/xy-pad) · [Dial](/components/dial)
