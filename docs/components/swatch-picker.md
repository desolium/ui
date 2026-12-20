# Swatch picker

Choose a named color, monochrome surface finish or transparent fill from a compact grid.

## Usage

```tsx
import { useState } from 'react'
import { SwatchPicker, type SwatchOption } from '@desolium/iris'

const finishes: SwatchOption[] = [
  { value: 'obsidian', label: 'Obsidian', color: '#141417', detail: '#141417' },
  { value: 'graphite', label: 'Graphite', color: '#2e2f36', detail: '#2e2f36' },
  { value: 'silver', label: 'Anodized', color: 'linear-gradient(135deg, #e5e6eb, #9b9da6)', detail: 'Brushed' },
  { value: 'chalk', label: 'Chalk', color: '#f3f3f5', detail: '#f3f3f5' },
  { value: 'cobalt', label: 'Cobalt', color: '#4f7ef2', detail: '#4f7ef2' },
  { value: 'amber', label: 'Amber', color: '#e6a84c', detail: '#e6a84c' },
  { value: 'glass', label: 'Tinted glass', color: '#6b93f859', detail: '35% alpha' },
  { value: 'none', label: 'Transparent', color: 'transparent', detail: 'None' },
]

export function Example() {
  const [surface, setSurface] = useState('cobalt')

  return (
    <SwatchPicker
      label="Backdrop fill"
      columns={4}
      options={finishes}
      value={surface}
      onValueChange={setSurface}
    />
  )
}
```

Pass any CSS color, 8-digit translucent hex (`#rrggbbaa`), CSS gradient finish or `'transparent'` on each swatch. Translucent and transparent entries automatically show a checkerboard underneath on the same element so rounded corners stay clean.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible heading and accessible name for the swatch radio group. |
| `options` | `readonly SwatchOption[]` | Required | Ordered swatches with `value`, `label`, and optional `color`, `detail` and `disabled`. |
| `value` | `string` | — | Controlled active swatch value. |
| `defaultValue` | `string` | First enabled | Initial uncontrolled swatch value. |
| `onValueChange` | `(value: string) => void` | — | Fires with the chosen swatch value after pointer or keyboard selection. |
| `columns` | `number` | Up to `6` | Grid column count (clamped to `1–12`); narrows automatically inside compact containers. |
| `size` | `'small' \| 'medium'` | `'medium'` | Chooses standard 36 px or compact 28 px swatch tiles. |
| `disabled` | `boolean` | `false` | Disables all swatches and the hidden form input. |
| `name` | `string` | — | Renders a hidden form input carrying the active swatch value. |

## Keyboard and accessibility

The grid exposes `role="radiogroup"` linked to its visible label via `aria-labelledby`, and each tile is a `role="radio"` button with `aria-checked`, an explicit `aria-label` and a tooltip carrying the swatch name and detail. Tab enters on the active or first enabled swatch. Left and Right arrows step linearly across enabled swatches (mirroring in right-to-left layouts), Up and Down move across visual rows to the closest enabled column, and Home and End jump to the first and last enabled swatch, updating the active selection immediately. The selection outline adapts to dark and light themes, and the checkmark switches between light ink, dark ink or a high-contrast monochrome badge over translucent and gradient finishes.

## Motion

Initial render stays still with no entry transitions. Pressing a swatch softens and compresses its fill inside a fixed hit target over 40 ms and rebounds cleanly on release. Changing selection pops the checkmark once and resolves the active readout label over 120 ms. Reduced motion removes checkmark pop, readout resolve, press scaling and blur while preserving immediate selection and contrast cues.

## Related

[Color picker](/components/color-picker) · [Choice cards](/components/choice-cards) · [Alignment grid](/components/alignment-grid)
