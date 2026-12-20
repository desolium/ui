# Uptime bar

Show the daily status of a service and the details of any day.

## Usage

```tsx
import { UptimeBar, type UptimeDay } from '@desolium/iris'

function buildHistory(): UptimeDay[] {
  const start = Date.UTC(2026, 9, 20)
  return Array.from({ length: 60 }, (_, index) => {
    const date = new Date(start + index * 86_400_000).toISOString().slice(0, 10)
    if (index === 34) {
      return {
        date,
        status: 'outage',
        uptime: 94.2,
        note: 'Database failover interrupted writes for 14 min.',
      }
    }
    if (index === 51) {
      return {
        date,
        status: 'degraded',
        uptime: 98.6,
        note: 'Elevated webhook latency in EU region.',
      }
    }
    return { date, status: 'operational', uptime: 100 }
  })
}

const history = buildHistory()

export function Example() {
  return <UptimeBar label="API gateway" days={history} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Service name shown in the header and used as the figure and slider label. |
| `days` | `readonly UptimeDay[]` | Required | Ordered daily records (`date` as ISO `yyyy-mm-dd`, `status`: `'operational' \| 'degraded' \| 'outage' \| 'none'`, `note?`, `uptime?`). |
| `summary` | `string` | Calculated percentage | Headline text shown beside the label; defaults to average uptime ignoring days with status `'none'`. |
| `locale` | `string` | `'en-US'` | Locale used for UTC date formatting and percentage numbers. |
| `labels` | `Partial<Record<UptimeStatus, string>>` | Operational, Degraded, Outage, No data | Words for the states, such as `{ operational: 'Crash-free' }`. |
| `measure` | `string` | `'uptime'` | Word after the calculated percentage. |
| `plain` | `boolean` | `false` | Drops the frame and background for content that already sits on a panel. |

## Keyboard and accessibility

The bar row is a single tab stop exposing `role="slider"` with `aria-valuetext` announcing the focused day's UTC date, status in words, uptime percentage and note. Press Left and Right arrows to step day by day (mirrored in right-to-left layouts), Home and End to jump to the oldest and newest shown days, and Escape to clear an active inspection. Hovering, focusing or touching any bar reveals its details in a readout contained inside the component. Operational, degraded, outage and no-data bars differ in height and texture as well as tone, and a visually hidden text alternative summarizes the period and lists only the recorded incidents rather than every ordinary day.

## Motion

Bars and the readout stay still at rest. The readout holds the height of its longest note, so moving across an incident never resizes the panel. Hovering, touch scrubbing and arrow-key navigation update the active bar highlight and day readout directly on the same frame with no transition, including when reduced motion is enabled.

## Related

[Heatmap](/components/heatmap) · [Badge](/components/badge)
