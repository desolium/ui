# Area chart

Plot one or two series over labeled points and inspect exact values by scrubbing or moving with the keyboard.

## Usage

```tsx
import { AreaChart } from '@desolium/iris'

export function Example() {
  return (
    <AreaChart
      label="Requests"
      series={['Current', 'Previous']}
      format={(value) => `${value}k`}
      data={[
        { label: 'Mon', values: [24, 19] },
        { label: 'Tue', values: [36, 28] },
        { label: 'Wed', values: [31, 34] },
        { label: 'Thu', values: [52, 41] },
        { label: 'Fri', values: [48, 39] },
        { label: 'Sat', values: [64, 46] },
        { label: 'Sun', values: [58, 51] },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the chart, figure and slider control. |
| `data` | `readonly AreaPoint[]` | Required | Ordered points with `label` and `values` array. |
| `series` | `readonly string[]` | Required | One or two series names; the second draws as a dashed line. |
| `format` | `(value: number) => string` | `String(value)` | Formats axis tick labels, readouts and screen reader values. |
| `height` | `number` | `140` | Plot area height in pixels (minimum 80). |
| `min` | `number` | clean scale with 0 | Explicit lower bound of the vertical axis. |
| `max` | `number` | clean scale with 0 | Explicit upper bound of the vertical axis. |
| `hidden` | `readonly string[]` | — | Controlled names of the series that are switched off. |
| `defaultHidden` | `readonly string[]` | `[]` | Series switched off at first. |
| `onHiddenChange` | `(hidden: string[]) => void` | — | Receives the hidden names when a legend entry is pressed. |
| `summary` | `string` | — | Optional supporting note attached to the chart and its description. |
| `value` | `number` | — | Controlled selected point index. |
| `defaultValue` | `number` | last index | Initial uncontrolled point index. |
| `onValueChange` | `(value: number) => void` | — | Receives the next point index on drag or keyboard navigation. |

## Keyboard and accessibility

Each name in the legend is a toggle button that hides or shows its series, and the axis adapts to what is left. One series always stays visible. Focus the plot area to highlight its edge with a soft halo and reveal the crosshair and floating readout at the current point. Press Left and Right arrows to step through points, Home and End to jump to the first and last points, and Escape to dismiss the readout. Pressing further past the first or last point marks that plot edge and announces the boundary once per collision in a polite live region. The plot exposes `role="slider"` with formatted `aria-valuetext` for each point, and includes a visually hidden data table so screen readers can browse every point and series. The second series uses a dashed line and an outlined point marker so differences never rely on color alone.

## Motion

The chart stays still at rest. Hovering, dragging, touch scrubbing and keyboard navigation reveal a soft radial light around the inspected point while the crosshair, markers and floating readout track on the same frame and stay sharp. Pressing past the first or last point with the keyboard nudges the plot gently toward that edge before settling back. Reduced motion disables the light entry and edge nudge while keeping the boundary mark and immediate updates.

## Related

[Sparkline](/components/sparkline) · [Bar chart](/components/bar-chart) · [Stat card](/components/stat-card)
