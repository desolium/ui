# Task progress

Track a multi-step background job or export pipeline with overall progress, step statuses and recovery actions.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { Button, TaskProgress, type TaskStep } from '@desolium/iris'

type ExportPhase = 'queued' | 'running' | 'failed' | 'done'

const STEPS: Record<ExportPhase, readonly TaskStep[]> = {
  queued: [
    { id: 'validate', label: 'Validate scene graph', status: 'ready', duration: '0.4 s' },
    { id: 'compile', label: 'Compile shaders', status: 'ready', duration: '1.8 s' },
    { id: 'encode', label: 'Encode 4K master', status: 'queued' },
    { id: 'upload', label: 'Upload package', status: 'queued' },
  ],
  running: [
    { id: 'validate', label: 'Validate scene graph', status: 'ready', duration: '0.4 s' },
    { id: 'compile', label: 'Compile shaders', status: 'ready', duration: '1.8 s' },
    { id: 'encode', label: 'Encode 4K master', status: 'building', detail: 'Pass 2 of 2 · 64 fps' },
    { id: 'upload', label: 'Upload package', status: 'queued' },
  ],
  failed: [
    { id: 'validate', label: 'Validate scene graph', status: 'ready', duration: '0.4 s' },
    { id: 'compile', label: 'Compile shaders', status: 'ready', duration: '1.8 s' },
    {
      id: 'encode',
      label: 'Encode 4K master',
      status: 'failed',
      detail: 'Hardware encoder disconnected before final pass.',
      duration: '3.1 s',
    },
    { id: 'upload', label: 'Upload package', status: 'queued' },
  ],
  done: [
    { id: 'validate', label: 'Validate scene graph', status: 'ready', duration: '0.4 s' },
    { id: 'compile', label: 'Compile shaders', status: 'ready', duration: '1.8 s' },
    { id: 'encode', label: 'Encode 4K master', status: 'ready', duration: '4.2 s' },
    { id: 'upload', label: 'Upload package', status: 'ready', duration: '1.1 s' },
  ],
}

export function Example() {
  const [phase, setPhase] = useState<ExportPhase>('queued')
  const [pct, setPct] = useState(50)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearInterval(timerRef.current), [])

  function runToCompletion() {
    window.clearInterval(timerRef.current)
    let next = 50
    setPhase('running')
    setPct(next)
    timerRef.current = window.setInterval(() => {
      next = Math.min(100, next + 10)
      setPct(next)
      if (next >= 100) {
        window.clearInterval(timerRef.current)
        setPhase('done')
      }
    }, 240)
  }

  return (
    <div className="iris ir-stack">
      <TaskProgress
        title="Exporting Orbit reel"
        detail="orbit-master.mov · 3840 × 2160"
        value={phase === 'done' ? 100 : pct}
        steps={STEPS[phase]}
        onCancel={() => {
          window.clearInterval(timerRef.current)
          setPhase('failed')
        }}
        onRetry={runToCompletion}
      />
      <div className="ir-center">
        <Button size="small" onClick={runToCompletion}>
          Simulate completion
        </Button>
        <Button
          size="small"
          onClick={() => {
            window.clearInterval(timerRef.current)
            setPhase('failed')
            setPct(64)
          }}
        >
          Simulate failure
        </Button>
      </div>
    </div>
  )
}
```

Pass measured overall progress via `value`, or omit `value` to derive the percentage directly from completed steps. Pair a failed step's `detail` with `onRetry` so the cause and recovery action stay directly next to the task.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible heading and accessible name for the task card and progressbar. |
| `steps` | `readonly TaskStep[]` | Required | Ordered subtasks with `id`, `label`, `status` (`'ready' \| 'building' \| 'failed' \| 'queued'`), and optional `detail` and `duration`. |
| `value` | `number` | Derived | Explicit overall percentage clamped to `0–100`; defaults to completed step ratio. |
| `detail` | `ReactNode` | — | Optional metadata shown beneath the job title. |
| `collapsible` | `boolean` | `true` | Allows collapsing and expanding the ordered step list. |
| `open` | `boolean` | — | Controlled expanded state of the step list. |
| `defaultOpen` | `boolean` | `true` | Initial uncontrolled expanded state. |
| `onOpenChange` | `(open: boolean) => void` | — | Fires when the step list toggles between expanded and collapsed. |
| `onCancel` | `() => void` | — | Shows a cancel button while work is queued or building. |
| `onRetry` | `() => void` | — | Shows a primary retry action when any step fails. |
| `cancelLabel` | `string` | `'Cancel'` | Label for the cancel button. |
| `retryLabel` | `string` | `'Retry'` | Label for the retry button. |

## Keyboard and accessibility

The card renders a `<section>` named by its visible title, containing a `role="progressbar"` with `aria-valuenow` and human-readable `aria-valuetext` reporting both percentage and completed step ratio. Each step pairs a distinct symbol with its visible status word (`Ready`, `Building`, `Failed`, `Queued`) so meaning never relies on color alone, and color stays strictly on the status icons. Tab reaches the collapse toggle (`aria-expanded`, `aria-controls`) and any visible Cancel or Retry button; collapsed step lists become `inert` so focus never enters hidden rows. When Cancel swaps to Retry (or the footer closes after activation), focus hands off cleanly to the replacement action or collapse toggle. A single polite live region announces once when the job completes or fails, staying quiet on mount and during percentage ticks.

## Motion

Initial render stays completely still with no fill sweep or entrance blur. Subsequent updates transition the monochrome progress fill smoothly over `--iris-move`, while the active building ring rotates only while a step is running and visible onscreen (pausing when collapsed, scrolled out of view or in a hidden tab). Collapsing or expanding the step list animates smoothly on a persistent grid row, and reaching completion pops the tabular percentage readout once. Reduced motion stops the active ring rotation and snaps bar updates, collapse states and press feedback in a single frame.

## Related

[Progress](/components/progress) · [Meter](/components/meter) · [Badge](/components/badge)
