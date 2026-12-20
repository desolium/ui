# Stat card

Show one measurement alongside its signed percentage change, comparison period and recent trend.

## Usage

```tsx
import { useState } from 'react'
import { Activity, Clock3 } from 'lucide-react'
import { SegmentedControl, StatCard } from '@desolium/iris'

const windows = {
  '7d': {
    period: 'vs last week',
    throughput: { value: '1.84', change: 12, trend: [1.2, 1.35, 1.28, 1.52, 1.61, 1.74, 1.84] },
    latency: { value: 42, change: -8, trend: [58, 54, 51, 49, 46, 44, 42] },
  },
  '30d': {
    period: 'vs last month',
    throughput: { value: '1.62', change: 5, trend: [1.4, 1.44, 1.49, 1.52, 1.55, 1.59, 1.62] },
    latency: { value: 48, change: 4, trend: [44, 45, 46, 47, 46, 47, 48] },
  },
} as const

export function Example() {
  const [range, setRange] = useState<'7d' | '30d'>('7d')
  const current = windows[range]
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <SegmentedControl
        label="Comparison window"
        value={range}
        onValueChange={(next) => setRange(next as '7d' | '30d')}
        options={[
          { value: '7d', label: '7 days' },
          { value: '30d', label: '30 days' },
        ]}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))',
          gap: 8,
        }}
      >
        <StatCard
          label="Throughput"
          value={current.throughput.value}
          unit="k/s"
          change={current.throughput.change}
          period={current.period}
          trend={current.throughput.trend}
          icon={<Activity size={14} />}
          href="#throughput"
        />
        <StatCard
          label="Latency"
          value={current.latency.value}
          unit="ms"
          change={current.latency.change}
          better="down"
          period={current.period}
          trend={current.latency.trend}
          icon={<Clock3 size={14} />}
        />
      </div>
    </div>
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the measurement. |
| `value` | `string \| number` | Required | Primary figure displayed in tabular numbers. |
| `unit` | `string` | — | Optional unit suffix shown beside the value. |
| `change` | `number` | — | Percentage delta rendered with an arrow, sign and accessible phrase. |
| `better` | `'up' \| 'down'` | `'up'` | Sets which direction counts as an improvement for status color and phrasing. |
| `period` | `string` | — | Comparison window such as `"vs last week"`. |
| `trend` | `readonly number[]` | — | Recent samples drawn as a small axis-free sparkline. |
| `icon` | `ReactNode` | — | Optional decorative icon in the card header. |
| `href` | `string` | — | Turns the entire card into a single link with press feedback and focus edge. |
| `plain` | `boolean` | `false` | Drops the frame and background for content that already sits on a panel. |

## Keyboard and accessibility

When `href` is set, the whole card is rendered as a single anchor element with a misty focus edge, activated with Enter. Without `href`, the card renders as a labeled group (`role="group"`). The percentage change pairs a directional arrow and sign with a screen reader phrase such as `"up 12 percent, improved"` or `"down 8 percent, improved"`, and status color is restricted to that labeled change badge. The decorative icon and trend sparkline are hidden from assistive technology.

## Motion

Cards remain still on initial render and at rest. When `value` updates while mounted, the new figure resolves once from a brief 4 px blur over 120 ms while the change badge gives a small pop. Linked cards raise border and surface contrast on hover, and softly compress and blur their inner content while pressed while keeping the link hit target fixed. Reduced motion disables value resolve, badge pop, transitions and press scaling while updating the displayed numbers immediately.

## Related

[Sparkline](/components/sparkline) · [Area chart](/components/area-chart) · [Badge](/components/badge)
