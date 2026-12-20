# Gauge

Display a single bounded measurement along a calibrated 180° semicircular or 270° radial arc with optional threshold and target markers.

## Usage

```tsx
import { Gauge } from '@desolium/iris'

export function Example() {
  return (
    <Gauge
      label="Cluster load"
      value={72}
      min={0}
      max={100}
      unit="%"
      arc={180}
      target={65}
      warnAt={85}
      detail="Target 65% · caution at 85%"
    />
  )
}
```

Set `arc={270}` for a deeper radial dial. Keep the arc monochrome by default, or pass `tone` when the instrument mark itself needs semantic color.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible heading and accessible name for the meter. |
| `value` | `number` | Required | Current measurement. Clamped visually and in `aria-valuenow` to `[min, max]`. |
| `min` | `number` | `0` | Lower bound of the calibrated scale. |
| `max` | `number` | `100` | Upper bound of the calibrated scale. |
| `unit` | `string` | — | Optional unit rendered beside the central tabular readout and spoken in `aria-valuetext`. |
| `format` | `(value: number) => string` | `String(value)` | Formats the central value, endpoint scale labels and accessible text. |
| `arc` | `180 \| 270` | `180` | Sweep angle of the calibrated arc in degrees. |
| `warnAt` | `number` | — | Threshold value marked across the track; displays a labeled `"High"` (or `"Limit"` at `max`) status pill when reached. |
| `target` | `number` | — | Target value indicated by an outer pointer notch on the calibrated scale. |
| `tone` | `'info' \| 'positive' \| 'caution' \| 'critical'` | — | Optional semantic color for the active value arc, pip and status pill. Monochrome when omitted. |
| `status` | `string` | — | Explicit labeled status badge shown in the header, overriding the automatic `warnAt` label. |
| `detail` | `ReactNode` | — | Optional supporting note rendered below the arc and linked through `aria-describedby`. |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | Controls maximum dial width and readout typography. |

## Keyboard and accessibility

The gauge is a read-only readout and stays out of the tab order. The dial container exposes `role="meter"` linked to the label via `aria-labelledby` and to `detail` via `aria-describedby`, with `aria-valuemin`, `aria-valuemax`, clamped `aria-valuenow` and formatted `aria-valuetext` (including unit, target and active status). The central readout uses tabular monospace figures (`--iris-figures`) rendered as HTML over the SVG so text scales crisply at 200% zoom. Threshold and target markers remain distinguishable by shape and labeled status without relying on color alone, including in forced-colors mode.

## Motion

The arc and indicator pip stay completely still on first render with no mount jump. Subsequent changes to `value` transition both the stroke fill and radial pip rotation along the curve in sync over 200 ms, while status label swaps resolve over 120 ms. Reduced motion snaps every update in a single frame.

## Related

[Meter](/components/meter) · [Progress](/components/progress) · [Dial](/components/dial)
