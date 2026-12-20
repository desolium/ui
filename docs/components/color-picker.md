# Color picker

Choose a color by saturation, brightness, hue, optional opacity, hex input or preset swatches.

## Usage

```tsx
import { ColorPicker } from '@desolium/iris'

export function Example() {
  return (
    <ColorPicker
      label="Accent color"
      defaultValue="#5b8defcc"
      alpha
      swatches={['#5b8def', '#22c55e', '#f59e0b', '#ef4444', '#a855f7']}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control group and its inputs. |
| `value` | `string` | — | Controlled hex value (`#rrggbb`, or `#rrggbbaa` when `alpha` is true). |
| `defaultValue` | `string` | `#000000` | Initial uncontrolled hex value. |
| `onValueChange` | `(value: string) => void` | — | Receives the formatted hex string when the color changes. |
| `alpha` | `boolean` | `false` | Shows the opacity strip over a checkerboard and outputs 8-digit hex values. |
| `swatches` | `readonly string[]` | — | Renders preset color buttons beside the hex input. |
| `disabled` | `boolean` | `false` | Blocks pointer, keyboard and text changes. |
| `name` | `string` | — | Adds a hidden form input carrying the current hex string. |

## Keyboard and accessibility

Tab moves through the saturation slider, brightness slider, hue slider, optional opacity slider, hex text input and swatch buttons. On any slider, arrow keys adjust the channel by one step and Home or End jump to either limit. Type 3, 4, 6 or 8 hex digits with or without `#` into the hex field and press Enter or blur to commit; invalid entries restore the previous color, mark the field border briefly and announce the restored hex via a polite live region, while Escape cancels an edit. Hue and saturation stay intact locally while dragging through black, white or gray.

## Motion

The saturation-brightness thumb, hue thumb and opacity thumb follow the pointer directly with no easing. Committing an invalid hex string gives the hex field a short sideways refusal shiver while keeping the restored text sharp. Swatches soften and compress inside their button frame on press, and focus adds a quiet misty halo that clears when focus leaves. Reduced motion removes the shiver, press scaling, blur and hover transitions while keeping direct pointer tracking and the dashed refusal border intact.

## Related

[Gradient editor](/components/gradient-editor) · [XY pad](/components/xy-pad)
