# Bar chart

Compare totals across a short series of categories.

## Usage

```tsx
import { BarChart } from '@desolium/iris'

export function Example() {
  return (
    <BarChart
      label="Visits"
      data={[14, 25, 18, 30, 23, 10, 16].map((value, i) => ({
        label: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][i],
        value,
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the readout and bar group. |
| `value` | `number` | — | Controlled selected bar index. |
| `defaultValue` | `number` | last index | Initial uncontrolled bar index. |
| `onValueChange` | `(value: number) => void` | — | Receives the selected bar index on activation. |
| `data` | `readonly Datum[]` | Required | Ordered pairs of category label and numeric value. |
| `unit` | `string` | — | Suffix appended to the displayed and announced value. |

## Keyboard and accessibility

Each bar is a button inside a named group (`role="group"`), labeled with its category, value and unit. Tab into the bars or move between them with Left and Right arrows (reversed in right-to-left layouts), Home and End to preview each category in the readout without changing selection. Pressing further past the first or last bar highlights that edge of the group and announces the boundary once per collision in a polite live region. Press Enter or Space to select the focused bar and update `aria-pressed`.

## Motion

Bars stay still at rest. Hovering or focusing a bar gathers a soft radial light behind that column while the header readout updates immediately and stays sharp. Pressing against the first or last bar with the keyboard leans the bar row slightly toward that edge before settling back, and pressing a bar softly compresses it from its base while keeping the button target fixed. Changing data adjusts bar heights over 200 ms. Reduced motion skips light transitions, edge lean, height travel and press scaling while keeping the boundary mark visible.

## Related

[Area chart](/components/area-chart) · [Sparkline](/components/sparkline) · [Donut chart](/components/donut-chart)
