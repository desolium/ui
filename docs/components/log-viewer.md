# Log viewer

Read, search and filter a stream of timestamped messages.

## Usage

```tsx
import { useState } from 'react'
import { Button, LogViewer, type LogEntry } from '@desolium/iris'

const initialEntries: LogEntry[] = [
  {
    id: 'log-1',
    time: '14:02:01',
    level: 'info',
    source: 'deploy',
    message: 'Started build #412 for release 2.4.0',
  },
  {
    id: 'log-2',
    time: '14:02:03',
    level: 'debug',
    source: 'cache',
    message: 'Restored 148 cached modules from local store',
  },
  {
    id: 'log-3',
    time: '14:02:06',
    level: 'info',
    source: 'worker',
    message: 'Bundled client assets and generated source maps for production verification',
  },
  {
    id: 'log-4',
    time: '14:02:09',
    level: 'info',
    source: 'worker',
    message: 'Uploaded 18 artifacts to staging bucket',
  },
  {
    id: 'log-5',
    time: '14:02:11',
    level: 'info',
    source: 'checks',
    message: 'Verified container checksums across 4 targets',
  },
  {
    id: 'log-6',
    time: '14:02:14',
    level: 'error',
    source: 'checks',
    message: 'Health probe timed out after 3000 ms',
    detail: 'POST /internal/health -> ETIMEDOUT\nendpoint: 10.24.0.18:8080\nattempt: 2',
  },
  {
    id: 'log-7',
    time: '14:02:17',
    level: 'warning',
    source: 'router',
    message: 'Slow upstream retry from eu-west-2 (640 ms)',
    detail: 'GET /api/v2/releases/412 -> 200 OK (640 ms)\nretry: 1 of 3\nregion: eu-west-2',
  },
  {
    id: 'log-8',
    time: '14:02:19',
    level: 'info',
    source: 'deploy',
    message: 'Promoted build #412 to active traffic across all regions',
  },
]

const nextEntries: Omit<LogEntry, 'id' | 'time'>[] = [
  {
    level: 'info',
    source: 'router',
    message: 'Drained connections from previous revision',
  },
  {
    level: 'warning',
    source: 'cache',
    message: 'Edge cache hit ratio dropped below 85% during warm-up',
    detail: 'window: 60s\nhit_ratio: 0.81\nmisses: 312',
  },
  {
    level: 'debug',
    source: 'worker',
    message: 'Compacted build metadata snapshot (42 KB)',
  },
  {
    level: 'error',
    source: 'deploy',
    message: 'Webhook delivery failed for release notification',
    detail: 'POST https://hooks.example.internal/releases -> 502 Bad Gateway',
  },
]

export function Example() {
  const [entries, setEntries] = useState(initialEntries)
  const [step, setStep] = useState(0)

  function addEntry() {
    const template = nextEntries[step % nextEntries.length]
    const totalSeconds = 20 + step * 3
    const minutes = String(2 + Math.floor(totalSeconds / 60)).padStart(2, '0')
    const seconds = String(totalSeconds % 60).padStart(2, '0')
    setEntries((list) => [
      ...list,
      {
        ...template,
        id: `log-added-${step + 1}`,
        time: `14:${minutes}:${seconds}`,
      },
    ])
    setStep((count) => count + 1)
  }

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <LogViewer
        label="Build log"
        entries={entries}
        height={176}
        onClear={() => setEntries([])}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button size="small" onClick={addEntry}>
          Add entry
        </Button>
      </div>
    </div>
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the log region, filter controls and viewport. |
| `entries` | `readonly LogEntry[]` | Required | Chronological stream of entries (`id`, `time`, `level`, `message`, `source?`, `detail?`). Stable `id` values serve as keys. |
| `follow` | `boolean` | — | Controlled stick-to-latest state. |
| `defaultFollow` | `boolean` | `true` | Initial uncontrolled follow state. |
| `onFollowChange` | `(follow: boolean) => void` | — | Called when scrolling pauses following or returning to the bottom resumes it. |
| `height` | `number` | `200` | Scrollable viewport height in pixels (minimum 96). |
| `onClear` | `() => void` | — | Renders a clear button in the header and runs when activated. |
| `empty` | `ReactNode` | `'No log entries'` | Content shown inside the viewport when `entries` is empty. |

## Keyboard and accessibility

Tab moves through the text filter, the level filter toggles, the optional clear button, the scrollable log viewport and any expandable detail buttons. Pressing Escape inside a nonempty filter clears the query. The viewport is focusable (`tabindex="0"`) so arrow and page keys scroll the stream, highlighting the outer container edge with a soft halo. Entries with `detail` expose a button with `aria-expanded` and `aria-controls` while keeping message text selectable. The log viewport sets `role="log"` with `aria-live="off"` so screen readers do not recite every incoming line; a separate polite status region announces filter counts, follow state changes and throttled batch summaries instead. Color is applied only to warning and error level labels, paired with distinct short words (`DBG`, `INF`, `WRN`, `ERR`).

## Motion

The stream stays still at rest and jumps directly when following new entries or returning to the latest line. Press feedback softens button labels and icons inside fixed targets. Expanding a detail block resolves gently over 120 ms and the Jump to latest pill enters over 120 ms; all transitions and animations are skipped under reduced motion.

## Related

[Code block](/components/code-block) · [Activity feed](/components/activity-feed)
