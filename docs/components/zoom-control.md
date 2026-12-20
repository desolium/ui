# Zoom control

Adjust canvas or document magnification with step buttons, a tabular readout and a preset menu.

## Usage

```tsx
import { useState } from 'react'
import { ZoomControl } from '@desolium/iris'

export function Example() {
  const [zoom, setZoom] = useState(100)

  return (
    <div className="iris ir-stack" style={{ justifyItems: 'center' }}>
      <ZoomControl
        label="Canvas zoom"
        value={zoom}
        onValueChange={setZoom}
        onFit={() => setZoom(75)}
        onReset={() => setZoom(100)}
      />
      <span className="ir-value">
        Viewport scale {(zoom / 100).toFixed(2)}×
      </span>
    </div>
  )
}
```

Use `ZoomControl` inside canvas toolbars, document headers or preview bars. Pass `onFit` or `onReset` to expose viewport actions beneath the preset percentages, and set `size="small"` for compact 32 px toolbars.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | `'Zoom'` | Accessible group name applied via `aria-label`. |
| `value` | `number` | — | Controlled zoom percentage. Clamped to `min–max`. |
| `defaultValue` | `number` | `100` | Initial uncontrolled zoom percentage (clamped to `min–max`). |
| `onValueChange` | `(value: number) => void` | — | Fires with the updated percentage after stepping or picking a preset. |
| `min` | `number` | `25` | Minimum zoom percentage. |
| `max` | `number` | `400` | Maximum zoom percentage. |
| `step` | `number` | `25` | Percentage increment used by `-`, `+` and keyboard stepping. |
| `presets` | `readonly number[]` | `[25, 50, 75, 100, 150, 200, 400]` | Preset percentages shown inside the popover menu; filtered to `min–max`. |
| `onFit` | `() => void` | — | Adds a fit action inside the popover and runs when selected. |
| `fitLabel` | `string` | `'Fit to view'` | Label for the fit action. |
| `onReset` | `() => void` | — | Adds a reset action inside the popover and runs on activation or `0`. |
| `resetLabel` | `string` | `'Reset to 100%'` | Label for the reset action. |
| `size` | `'small' \| 'medium'` | `'medium'` | Uses 40 px form height or 32 px toolbar height. |
| `disabled` | `boolean` | `false` | Disables all buttons and prevents opening the preset popover. |

## Keyboard and accessibility

Tab moves through Zoom out, the percentage menu trigger and Zoom in. While focus is inside the strip and the popover is closed, `+` or `=` zooms in, `-` or `_` zooms out, and `0` triggers `onReset` or returns to 100%. When focus is on the percentage trigger, arrow keys step by `step` (doubling with Shift), Home and End jump to `min` and `max`, and Enter or Space opens the preset popover. Inside the popover, Up and Down arrows, Home and End move across preset percentages and actions, while Escape closes the menu and restores focus to the trigger. Reaching `min` or `max` announces the bound once per collision in a polite live region.

## Motion

Step buttons and the percentage trigger soften and compress only their inner glyphs on press inside fixed targets, and the chevron rotates 180 degrees as the preset popover resolves from 6 px of blur over 220 ms. Selecting a preset pops the tabular percentage once. Pushing past `min` or `max` leans the strip 3 px toward the blocked end and briefly highlights that inner edge. Reduced motion keeps the inner edge cue and instant state updates while disabling blur, leaning, pop and rotation transitions.

## Related

[Number stepper](/components/number-stepper) · [Popover](/components/popover) · [Toolbar](/components/toolbar)
