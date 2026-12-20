# Gradient editor

Add, move, recolor and remove stops along a linear gradient and adjust its angle.

## Usage

```tsx
import { GradientEditor } from '@desolium/iris'

export function Example() {
  return (
    <GradientEditor
      label="Sky gradient"
      defaultValue={{
        angle: 135,
        stops: [
          { id: 'start', color: '#5b8def', position: 0 },
          { id: 'mid', color: '#a855f7', position: 52 },
          { id: 'end', color: '#f59e0b', position: 100 },
        ],
      }}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the gradient editor group. |
| `value` | `GradientValue` | — | Controlled gradient with `stops` (`{ id, color, position }[]`) and `angle` (0–360). |
| `defaultValue` | `GradientValue` | Two-stop 90° gradient | Initial uncontrolled gradient value. |
| `onValueChange` | `(value: GradientValue) => void` | — | Receives the updated gradient whenever stops or angle change. |
| `max` | `number` | `6` | Maximum number of stops allowed (minimum is fixed at 2). |
| `disabled` | `boolean` | `false` | Blocks adding, dragging, recoloring and removing stops. |

## Keyboard and accessibility

Click the stop bar or activate the Add stop button to insert a new stop using the interpolated color at that position. Each stop handle exposes a slider role with its position and hex color. Tab to a stop and use arrow keys to move it by 1%, hold Shift for 10% steps, press Home or End for 0% or 100%, and press Delete or Backspace (or activate Remove stop) to remove it while at least two stops remain; attempting to remove at two stops or add past `max` announces the limit once in a polite live region and raises the stop count's contrast. Activate the swatch button to open a [Color picker](/components/color-picker) popover; Escape closes the popover and returns focus to the swatch. The position and angle fields accept typed numbers as well as Up and Down arrows.

## Motion

Dragged stops follow the pointer immediately, even when dragged past neighboring stops, while the angled preview and left-to-right stop bar redraw on every pointer event. Trying to delete past two stops or add beyond `max` triggers a brief refusal shiver on the stop bar and a quick pop on the stop counter. The color picker popover resolves from a light blur as it opens and finishes its entrance immediately on direct input. Reduced motion disables the refusal motion, popover entrance blur and press transitions while keeping the high-contrast limit readout and editing behavior intact.

## Related

[Color picker](/components/color-picker) · [Range slider](/components/range-slider)
