# Transform box

Position, resize and rotate a 2D object directly on a bounded stage or through compact numeric coordinates.

## Usage

```tsx
import { useState } from 'react'
import { TransformBox, type TransformValue } from '@desolium/iris'

export function Example() {
  const [box, setBox] = useState<TransformValue>({
    x: 96,
    y: 52,
    width: 128,
    height: 92,
    rotation: 0,
  })

  return (
    <TransformBox
      label="Mask frame"
      value={box}
      onValueChange={setBox}
    >
      Plate 01
    </TransformBox>
  )
}
```

Use `TransformBox` in layout, mask, crop or motion editors where operators combine direct pointer manipulation with exact numeric inspection. Holding Shift while dragging a corner preserves aspect ratio temporarily, and holding Shift while dragging the top rotation handle snaps to 15° steps.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the transform gizmo group and header title. |
| `value` | `TransformValue` | — | Controlled transform `{ x, y, width, height, rotation }` in stage units and degrees (`-180..180`). |
| `defaultValue` | `TransformValue` | Centered frame | Initial uncontrolled transform; also serves as the Reset target. |
| `onValueChange` | `(value: TransformValue) => void` | — | Called continuously while moving, resizing, rotating or editing fields. |
| `stageWidth` | `number` | `320` | Logical width of the bounded stage. |
| `stageHeight` | `number` | `200` | Logical height of the bounded stage. |
| `minSize` | `number` | `24` | Minimum width and height in stage units. |
| `defaultLocked` | `boolean` | `false` | Initial state of the aspect-ratio lock toggle. |
| `children` | `ReactNode` | — | Optional label or visual preview rendered inside the box. |
| `disabled` | `boolean` | `false` | Blocks dragging, handle edits and numeric inputs. |

## Keyboard and accessibility

Focus the object body to move, scale and rotate without a pointer: Arrow keys nudge `X` and `Y` by `1` (or `10` with Shift), `[` and `]` rotate by `1°` (Shift for `15°`), `+` and `-` scale width and height around the box center, and `0` resets rotation to `0°`. Tabbing forward moves through the top rotation handle (Left/Right or Up/Down arrows rotate by `1°`, Shift for `15°`, Home/End reach `-180°`/`180°`, Enter resets to `0°`) and the four corner resize handles (Arrow keys resize from that corner, Shift × 10). Each inspector input (`X`, `Y`, `W`, `H`, `R`) accepts typed numbers as well as Up and Down arrows, and the lock and reset buttons expose `aria-pressed` and status announcements.

## Motion

Dragging the box, any corner handle or the rotation knob tracks the pointer 1:1 with zero easing or blur, keeping the opposite corner fixed during rotated resizes. Dashed center alignment guides fade in over 120 ms when the object centers on either stage axis, and resetting flashes a brief 420 ms halo glow around the stage. Reduced motion via the system preference or `data-motion="reduced"` disables guide fades, reset glow and press transitions while keeping direct manipulation immediate.

## Related

[XY pad](/components/xy-pad) · [Alignment grid](/components/alignment-grid) · [Annotator](/components/annotator)
