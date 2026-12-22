# Progress

Track a task with a segmented meter and a percentage.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button, Progress } from '@desolium/iris'

export function Example() {
  const [value, setValue] = useState(68)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function replay() {
    cancelAnimationFrame(frame.current)
    setValue(0)
    let last = 0
    const start = performance.now()
    const step = (now: number) => {
      const next = Math.min(100, Math.floor((now - start) / 25))
      if (next !== last) {
        last = next
        setValue(next)
      }
      if (next < 100) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }
  const label =
    value === 100
      ? 'Build complete'
      : value < 20
        ? 'Resolving packages'
        : value < 84
          ? 'Compiling shaders'
          : 'Bundling assets'
  return (
    <div className="iris ir-row" style={{ maxWidth: 312, marginInline: 'auto' }}>
      <Progress value={value} label={label} />
      <Button
        size="icon"
        aria-label="Replay progress"
        title="Replay progress"
        onClick={replay}
      >
        <RotateCcw size={16} />
      </Button>
      <span role="status" className="ir-sr">
        {value === 100 && 'Build complete'}
      </span>
    </div>
  )
}
```

The replay button uses a `lucide-react` icon and a timer to demonstrate a build. In your app, pass the measured percentage from the task. Use a Building badge when the total is unknown.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short visible and accessible name for the progressbar. |
| `value` | `number` | Required | Percentage. Finite values round and clamp to 0–100. Non-finite input renders 0. |

## Keyboard and accessibility

The meter exposes `role="progressbar"` with `aria-label`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow` and `aria-valuetext` with the `%` unit. The decorative tick meter is marked `aria-hidden`. Avoid announcing every intermediate percentage; announce task completion once in a separate live region as shown above.

## Motion

The fill and leading highlight track the measured value across evenly spaced ticks without lagging transitions, clamped inside the bar width in both LTR and RTL layouts. Only a change in `label` after mount softens and resolves the text over 120 ms while the tabular percentage stays sharp. Reaching 100% sends a single sweep of light across the ticks as the percentage pops and settles, once per completion and never when mounted at 100%. Reduced motion skips the sweep, pop and label resolve while keeping the completed bar and full-contrast percentage.

## Related

[Badge](/components/badge) · [Toast](/components/toast) · [Skeleton](/components/skeleton)
