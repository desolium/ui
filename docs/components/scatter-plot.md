# Scatter plot

Compare two numeric dimensions across one or more series, with optional bubble sizing, crosshair inspection and toggleable series.

## Usage

```tsx
import { ScatterPlot } from '@desolium/iris'

export function Example() {
  return (
    <ScatterPlot
      label="Endpoint latency"
      xLabel="Throughput"
      yLabel="p95 latency"
      sizeLabel="Errors"
      formatX={(v) => `${v} req/s`}
      formatY={(v) => `${v} ms`}
      formatSize={(v) => `${v}/hr`}
      series={[
        {
          name: 'Edge',
          data: [
            { x: 120, y: 24, label: 'fra-1', size: 2 },
            { x: 240, y: 31, label: 'iad-2', size: 5 },
            { x: 380, y: 42, label: 'sin-1', size: 8 },
            { x: 510, y: 54, label: 'nrt-1', size: 12 },
          ],
        },
        {
          name: 'Origin',
          data: [
            { x: 95, y: 68, label: 'us-east', size: 4 },
            { x: 210, y: 82, label: 'eu-west', size: 11 },
            { x: 340, y: 108, label: 'ap-south', size: 18 },
            { x: 460, y: 134, label: 'sa-east', size: 24 },
          ],
        },
      ]}
    />
  )
}
```

Series stay monochrome by default and separate by shape: filled circles, hollow rings, filled diamonds and hollow squares. Pass `tone` on a series only when its mark needs semantic emphasis.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the chart, figure and slider control. |
| `series` | `readonly ScatterSeries[]` | Required | Series definitions (`name`, `data`, optional `tone`). Each point holds `x`, `y`, and optional `label` and `size`. |
| `xLabel` | `string` | — | Label for the horizontal axis and X coordinate readout. |
| `yLabel` | `string` | — | Label for the vertical axis and Y coordinate readout. |
| `formatX` | `(value: number) => string` | `String(value)` | Formats horizontal axis ticks, readouts and screen-reader coordinates. |
| `formatY` | `(value: number) => string` | `String(value)` | Formats vertical axis ticks, readouts and screen-reader coordinates. |
| `formatSize` | `(value: number) => string` | `String(value)` | Formats bubble `size` values in the readout and hidden table. |
| `sizeLabel` | `string` | `'Size'` | Label shown next to a point's `size` value in the readout and table. |
| `xMin` | `number` | auto nice scale | Explicit lower bound of the horizontal axis. |
| `xMax` | `number` | auto nice scale | Explicit upper bound of the horizontal axis. |
| `yMin` | `number` | auto nice scale | Explicit lower bound of the vertical axis. |
| `yMax` | `number` | auto nice scale | Explicit upper bound of the vertical axis. |
| `height` | `number` | `180` | Plot area height in pixels (minimum 100). |
| `summary` | `string` | — | Optional supporting note attached to the chart and its description. |
| `hidden` | `readonly string[]` | — | Controlled names of series toggled off in the legend. |
| `defaultHidden` | `readonly string[]` | `[]` | Series switched off initially. |
| `onHiddenChange` | `(hidden: string[]) => void` | — | Receives the updated hidden series names when a legend item is toggled. |
| `onSelect` | `(selection: ScatterSelection) => void` | — | Fires when a point is clicked, tapped or activated with Enter or Space. |

## Keyboard and accessibility

Each legend item is a toggle button with `aria-pressed` that hides or reveals its series and recalculates both axes. Attempting to hide the last visible series refuses the action and announces that one series stays visible. Focusing the plot reveals the crosshair and floating coordinate readout on the current point without shifting surrounding layout. Press Left and Right (or Down and Up) arrows to traverse points ordered left-to-right along the horizontal axis, Home and End to jump to the first and last point, Enter or Space to fire `onSelect`, and Escape to dismiss the readout. Pressing past either end marks that plot edge and announces the boundary once per collision in a polite status region. The plot exposes `role="slider"` with full coordinate `aria-valuetext` and renders a visually hidden data table for browsing every point.

## Motion

The plot stays still at rest. Hovering, touch scrubbing and keyboard traversal update the crosshair, active marker ring and floating readout on the same frame without blurring values. Hitting either boundary nudges the plot gently toward that edge, and trying to hide the final visible series shivers the legend toggle. Reduced motion disables the halo fade, boundary nudge and refusal shiver while preserving immediate inspection.

## Related

[Area chart](/components/area-chart) · [Bar chart](/components/bar-chart) · [Heatmap](/components/heatmap)
