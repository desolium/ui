# Donut chart

Inspect how categories contribute to a total.

## Usage

```tsx
import { DonutChart } from '@desolium/iris'

export function Example() {
  return (
    <DonutChart
      label="Storage"
      unit=" GB"
      data={[
        { label: 'Photos', value: 42 },
        { label: 'Audio', value: 26 },
        { label: 'Other', value: 12 },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the chart group. |
| `value` | `number` | — | Controlled selected segment index. |
| `defaultValue` | `number` | last index | Initial uncontrolled segment index. |
| `onValueChange` | `(value: number) => void` | — | Receives the selected segment index on activation. |
| `data` | `readonly Datum[]` | Required | Ordered pairs of category label and positive numeric value. |
| `hidden` | `readonly string[]` | — | Controlled labels of the categories left out of the ring. |
| `defaultHidden` | `readonly string[]` | `[]` | Categories left out at first. |
| `onHiddenChange` | `(hidden: string[]) => void` | — | Receives the hidden labels when a category is switched off or on. |
| `unit` | `string` | — | Suffix appended to each legend value. |

## Keyboard and accessibility

The chart is grouped with `role="group"` and `aria-label`. The SVG ring is hidden from assistive technology while the adjacent legend exposes every category and value as a focusable button. Move through legend items with Tab or Up and Down arrows, Home and End, and press Enter or Space to select a segment. The eye beside a category takes it out of the ring and the total, and the shares of the others adapt. One category always stays visible. Selection updates `aria-pressed`; hovering a ring slice or legend button previews its percentage in the center without changing the pressed state.

## Motion

The ring stays still at rest. Hiding a category closes its arc while the others spread over 200 ms. Inspecting a segment widens its stroke over 200 ms with a damped rebound, while the chosen slice lifts slightly outward from the ring and pops the center percentage readout when selection changes. Legend buttons use standard press feedback on activation. Reduced motion disables stroke transitions, slice lift travel, readout pop and press scaling while keeping the chosen slice offset clearly visible.

## Related

[Bar chart](/components/bar-chart) · [Sparkline](/components/sparkline) · [Area chart](/components/area-chart)
