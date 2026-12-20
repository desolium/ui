# Sparkline

Inspect a trend one sample at a time.

## Usage

```tsx
import { Sparkline } from '@desolium/iris'

export function Example() {
  return (
    <Sparkline
      label="Latency"
      unit="ms"
      data={[42, 34, 37, 28, 30, 23, 31, 20, 22, 18, 22, 14].map((value, i) => ({
        label: `Run ${i + 1}`,
        value,
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the readout and range input. |
| `value` | `number` | — | Controlled selected sample index. |
| `defaultValue` | `number` | last index | Initial uncontrolled sample index. |
| `onValueChange` | `(value: number) => void` | — | Receives the next sample index when changed. |
| `data` | `readonly Datum[]` | Required | Ordered pairs of label and numeric value. |
| `unit` | `string` | — | Suffix appended to the displayed and announced value. |

## Keyboard and accessibility

Focus the plot to step through samples with Left and Right arrows, or press Home and End to jump to the first and last points. A visually hidden range input exposes `aria-label` and a formatted `aria-valuetext` combining each sample's label, value and unit. Pressing further past the first or last point marks that boundary on the plot edge and announces the limit once per collision in a polite live region. Focus shows a single contrasting edge and soft halo around the plot area. When fewer than two samples are present, the input is disabled and the single sample or empty state remains readable.

## Motion

The plot stays still at rest. Hovering, dragging and keyboard focus bring up a soft radial light behind the inspected point while the marker, point dot and header readout track immediately and stay sharp. Pressing against the first or last point with the keyboard nudges the plot gently toward that end before settling back. Reduced motion disables the light fade and edge nudge while keeping the boundary mark and immediate updates.

## Related

[Area chart](/components/area-chart) · [Stat card](/components/stat-card) · [Bar chart](/components/bar-chart)
