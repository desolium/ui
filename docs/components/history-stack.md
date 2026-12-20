# History stack

Inspect chronological edits, step backward or forward and jump directly to any saved snapshot.

## Usage

```tsx
import { useState } from 'react'
import { Crop, Contrast, Layers, SlidersHorizontal, Sparkles, Type } from 'lucide-react'
import { HistoryStack, type HistoryEntry } from '@desolium/iris'

const entries: HistoryEntry[] = [
  { id: 'open', label: 'Open document', detail: 'ridge-master.raw · 4096×2730', timestamp: '14:02', icon: <Layers size={14} /> },
  { id: 'crop', label: 'Crop frame', detail: '16:10 · 3840×2400', timestamp: '14:04', icon: <Crop size={14} /> },
  { id: 'exposure', label: 'Adjust levels', detail: 'Black 8 · Gamma 1.12', timestamp: '14:06', icon: <SlidersHorizontal size={14} /> },
  { id: 'curve', label: 'Apply S-curve', detail: '4 tone points', timestamp: '14:09', icon: <Contrast size={14} /> },
  { id: 'title', label: 'Add plate caption', detail: 'Geist Mono · 12 px', timestamp: '14:11', icon: <Type size={14} /> },
  { id: 'grain', label: 'Add fine film grain', detail: 'Amount 6%', timestamp: '14:14', icon: <Sparkles size={14} /> },
]

export function Example() {
  const [step, setStep] = useState(3)

  return (
    <HistoryStack
      label="Edit history"
      entries={entries}
      value={step}
      onValueChange={setStep}
    />
  )
}
```

Use `HistoryStack` alongside a canvas or document editor to visualize past actions and undone future branches. Applied steps remain crisp while undone steps dim behind a dashed rail, signaling that clicking any snapshot restores that state immediately.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name and header title for the history panel. |
| `entries` | `readonly HistoryEntry[]` | Required | Chronological snapshots with `id`, `label`, optional `detail`, `timestamp` and `icon`. |
| `value` | `number` | — | Controlled zero-based index of the active snapshot. |
| `defaultValue` | `number` | Last entry index | Initial active snapshot index when uncontrolled. |
| `onValueChange` | `(value: number) => void` | — | Called when the user clicks a snapshot, presses Enter/Space or uses Undo/Redo. |
| `empty` | `ReactNode` | `'No history yet'` | Content displayed when `entries` is empty. |
| `disabled` | `boolean` | `false` | Disables Undo, Redo and snapshot jumping. |

## Keyboard and accessibility

The header provides Undo and Redo buttons with accessible names and a tabular step readout (`4 of 6`). When Undo reaches the initial snapshot or Redo reaches the latest snapshot and disables itself, focus transfers automatically to the opposite enabled button and announces the boundary once in a polite live region. The snapshot list uses `role="listbox"` with `role="option"` rows, `aria-selected`, `aria-current="step"` on the active state and screen-reader suffixes (`, undone`, `, current state`). A single roving `tabindex` keeps the list to one Tab stop; ArrowUp, ArrowDown, Home and End move focus through snapshots without changing state, and Enter or Space jumps to the focused snapshot.

## Motion

`HistoryStack` stays still at rest. Undo and Redo buttons compress slightly on press via `pressFeedback`, hitting the first or last snapshot pops the step counter once over 260 ms, and jumping to a row shifts the active 2 px bar and scales the timeline node over 200 ms with a damped spring. Reduced motion via the system preference or `data-motion="reduced"` disables all transitions, blur and scaling while preserving clear contrast between past, active and undone snapshots.

## Related

[Activity feed](/components/activity-feed) · [Item list](/components/item-list) · [Layer list](/components/layer-list)
