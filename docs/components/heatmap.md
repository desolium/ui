# Heatmap

Find patterns in a dense sequence of daily counts.

## Usage

```tsx
import { Heatmap } from '@desolium/iris'

export function Example() {
  return (
    <Heatmap
      label="Contributions"
      data={Array.from({ length: 105 }, (_, i) => ({
        label: `Day ${i + 1}`,
        value: (i * i + 3 * i + Math.floor(i / 7)) % 17,
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the readout and cell grid group. |
| `value` | `number` | — | Controlled selected cell index. |
| `defaultValue` | `number` | last index | Initial uncontrolled cell index. |
| `onValueChange` | `(value: number) => void` | — | Receives the selected cell index on click or arrow navigation. |
| `data` | `readonly Datum[]` | Required | Ordered pairs of cell label and numeric count. |
| `unit` | `string` | — | Suffix appended to the displayed and announced count. |
| `rows` | `number` | `7` | Visible row count per column (clamped between 1 and 24). |

## Keyboard and accessibility

The grid uses roving tab index so Tab enters directly on the active cell rather than stepping through every cell. Press Up and Down arrows to move within a column, Left and Right arrows to step across columns (reversed in right-to-left layouts), and Home or End to reach the first or last cell. Each cell announces its label, count and unit, marks the active cell with `aria-pressed`, and shows a contrasting focus edge and soft halo when keyboard-focused.

## Motion

Cells stay still at rest. Hovering or navigating with arrow keys updates the readout and inspection outline immediately with no transition, including under reduced motion.

## Related

[Area chart](/components/area-chart) · [Sparkline](/components/sparkline) · [Bar chart](/components/bar-chart)
