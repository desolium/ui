# Curve editor

Shape a multi-point monotone cubic tone or automation curve directly on a coordinate grid.

## Usage

```tsx
import { useState } from 'react'
import { CurveEditor, type CurvePoint } from '@desolium/iris'

const initialCurve: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 0.25, y: 0.16 },
  { x: 0.75, y: 0.84 },
  { x: 1, y: 1 },
]

export function Example() {
  const [points, setPoints] = useState<CurvePoint[]>(initialCurve)

  return (
    <CurveEditor
      label="Tone curve"
      value={points}
      onValueChange={setPoints}
    />
  )
}
```

Use `CurveEditor` for tonal grading, contrast lookup tables and multi-keyframe automation curves that need arbitrary ordered control points without overshoot. For two-handle CSS timing functions, use [Easing editor](/components/easing-editor).

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the curve editor group and header title. |
| `value` | `CurvePoint[]` | — | Controlled array of ordered `{ x, y }` points normalized to `0..1`. |
| `defaultValue` | `CurvePoint[]` | Linear `[{ x: 0, y: 0 }, { x: 1, y: 1 }]` | Initial uncontrolled curve points. |
| `onValueChange` | `(value: CurvePoint[]) => void` | — | Called continuously as points are inserted, dragged, nudged or removed. |
| `lockEndpoints` | `boolean` | `true` | Keeps the first point pinned to `x = 0` and the last pinned to `x = 1` while allowing vertical adjustment. |
| `maxPoints` | `number` | `12` | Maximum number of control points permitted on the curve. |
| `presets` | `boolean \| readonly CurvePreset[]` | `true` | Displays built-in `Linear`, `S-Curve`, `Lift` and `Matte` presets, custom presets, or hides the strip when `false`. |
| `disabled` | `boolean` | `false` | Blocks inserting, dragging, removing points and applying presets. |

## Keyboard and accessibility

Click anywhere on the canvas to insert a new point and begin dragging it immediately, or double-click an interior point to remove it. Each control point is a focusable button announcing its role and `(input, output)` coordinates and referencing keyboard help via `aria-describedby`. Press Arrow keys to nudge the focused point by `0.01`, hold Shift with arrows for `0.10`, press Home or End to snap output to `0` or `1`, press Enter to return the point to the linear diagonal (`y = x`), and press Delete or Backspace (or activate Remove point) to remove an interior point while transferring focus to its neighbor. Attempting to exceed `maxPoints` or delete an endpoint announces the constraint once in a polite live region.

## Motion

The Fritsch–Carlson monotone cubic spline, filled curve veil, crosshair guides, control point handle and live `(in → out)` tabular readout update on every pointer move without easing or blur. Refused edits such as deleting an endpoint or exceeding `maxPoints` trigger a brief 280 ms sideways shiver on the canvas. Reduced motion via the system preference or `data-motion="reduced"` disables refusal motion, hover halos and press transitions while keeping direct manipulation immediate.

## Related

[Easing editor](/components/easing-editor) · [Histogram](/components/histogram) · [XY pad](/components/xy-pad)
