# Scrub field

Drag a label sideways to change a number, or type an exact value.

## Usage

```tsx
import { useState } from 'react'
import { ScrubField } from '@desolium/iris'

export function Example() {
  const [frame, setFrame] = useState({ x: 120, y: 80, w: 320, h: 240 })
  return (
    <div
      className="iris"
      role="group"
      aria-label="Frame geometry"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: 8,
        maxWidth: 280,
        marginInline: 'auto'
      }}
    >
      <ScrubField
        label="X position"
        icon="X"
        value={frame.x}
        onValueChange={(x) => setFrame((prev) => ({ ...prev, x }))}
        unit="px"
      />
      <ScrubField
        label="Y position"
        icon="Y"
        value={frame.y}
        onValueChange={(y) => setFrame((prev) => ({ ...prev, y }))}
        unit="px"
      />
      <ScrubField
        label="Width"
        icon="W"
        value={frame.w}
        min={1}
        max={4096}
        onValueChange={(w) => setFrame((prev) => ({ ...prev, w }))}
        unit="px"
      />
      <ScrubField
        label="Height"
        icon="H"
        value={frame.h}
        min={1}
        max={4096}
        onValueChange={(h) => setFrame((prev) => ({ ...prev, h }))}
        unit="px"
      />
    </div>
  )
}
```

Drag the leading glyph or label horizontally to scrub the number. Hold Shift for 10× steps or Alt for 0.1× steps, including mid-drag. Click the value—or tap the handle without dragging—to select and type a number directly.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the field and fallback text for the scrub handle. |
| `value` | `number` | — | Controlled numeric value. |
| `defaultValue` | `number` | 0 (clamped) | Initial uncontrolled value, clamped to `min` and `max` when supplied. |
| `onValueChange` | `(value: number) => void` | — | Receives each numeric update while scrubbing, stepping or committing. |
| `min` | `number` | — | Lower bound for scrubbed, stepped and typed values. |
| `max` | `number` | — | Upper bound for scrubbed, stepped and typed values. |
| `step` | `number` | 1 | Base increment for dragging and arrow keys. |
| `unit` | `string` | — | Trailing unit suffix displayed inside the field and exposed to assistive technology. |
| `icon` | `ReactNode` | — | Short glyph such as `X` or `W`, or an icon, placed in the scrub handle. |
| `name` | `string` | — | Form field name submitted with the input. |
| `disabled` | `boolean` | false | Blocks scrubbing, typing and keyboard stepping. |

## Keyboard and accessibility

The input exposes `role="spinbutton"` with `aria-label`, `aria-valuenow`, optional `aria-valuemin` and `aria-valuemax`, and `aria-valuetext` when `unit` is set. Up and Down arrows step by `step` (10× with Shift, 0.1× with Alt), Page Up and Page Down step by 10×, and Home and End jump to finite bounds when not editing text. Enter commits a typed draft, and Escape restores the previous value—both while typing and while scrubbing. Scrubbing, stepping or committing past `min` or `max` announces the reached limit once per collision through a polite live region, and an invalid non-numeric commit announces the restored value.

## Motion

Pressing the scrub handle gives a brief contact soften that clears as soon as horizontal scrubbing begins. Scrubbed numbers and typed text update immediately on every pointer or key event with no easing or blur. Pushing past `min` or `max` leans the field 3 px toward the blocked side once per collision and briefly marks that inner edge, while an invalid typed commit gives a short horizontal shiver. Reduced motion keeps the inner edge mark and direct value tracking while skipping contact softening, leaning and shivering.

## Related

[Number stepper](/components/number-stepper) · [Slider](/components/slider)
