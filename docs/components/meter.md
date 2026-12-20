# Meter

Show how much of a limited capacity is in use, as a single total or broken into labeled segments.

## Usage

```tsx
import { Meter } from '@desolium/iris'

const formatGigabytes = (value: number) => `${value} GB`

export function Example() {
  return (
    <Meter
      label="Storage"
      max={10}
      format={formatGigabytes}
      segments={[
        { label: 'Media', value: 3.8 },
        { label: 'Backups', value: 2.1 },
        { label: 'Logs', value: 1.3 },
      ]}
      detail="2.8 GB free in this workspace."
    />
  )
}
```

Pass `value` for a single total or `segments` to split the bar by category with a legend underneath. Provide `format` to add units such as `GB`, `MB` or seat counts; repeated trailing units collapse cleanly in the readout (`7.2 of 10 GB`). Set `size="compact"` inside dense toolbars, table cells or sidebars.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible and accessible name for the meter. |
| `value` | `number` | — | Current usage in single-value mode. Use either `value` or `segments`. Negative or non-finite values clamp to `0`. |
| `segments` | `readonly MeterSegment[]` | — | Ordered `{ label, value }` items for a segmented meter and legend. Positive tiny segments keep a minimum visible width. |
| `max` | `number` | Required | Capacity limit. Values over `max` fill the track without overflowing; a zero or negative `max` clamps to `0`. |
| `format` | `(value: number) => string` | `String` | Formats the total, limit and legend values. |
| `warnAt` | `number` | `0.9` | Fraction of `max` at which the `"Almost full"` status label appears. Clamped to `0–1`. |
| `detail` | `ReactNode` | — | Optional supporting note rendered below the track or legend. |
| `size` | `'default' \| 'compact'` | `'default'` | Chooses standard or compact track height, spacing and legend typography. |

## Keyboard and accessibility

The meter is a non-interactive readout, so it does not enter the tab order. The bar track exposes `role="meter"` linked to the visible label via `aria-labelledby` and to `detail` via `aria-describedby`, with `aria-valuemin="0"`, `aria-valuemax`, clamped `aria-valuenow` and human-readable `aria-valuetext` (for example `"7.2 of 10 GB used"`). When usage reaches `warnAt` or `max`, a labeled status pill pairs a distinct symbol with `"Almost full"` or `"Full"` and appends that state to `aria-valuetext`. Status color is restricted to that label, while segments remain monochrome and separate by both tone and texture, including in forced-colors mode.

## Motion

The bar never animates on first render and stays still at rest. Subsequent changes to `value`, `segments` or `max` transition segment widths smoothly over 200 ms, and status label changes resolve gently over 120 ms. Reduced motion snaps width and status updates in a single frame.

## Related

[Progress](/components/progress) · [Donut chart](/components/donut-chart) · [Stat card](/components/stat-card)
