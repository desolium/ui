# JSON viewer

Inspect nested objects and arrays with collapsible branches, search filtering, circular-reference protection and one-click path or value copying.

## Usage

```tsx
import { JsonViewer } from '@desolium/iris'

const payload = {
  service: 'iris-edge',
  version: '2.4.0',
  healthy: true,
  fallback: null,
  regions: ['fra-1', 'iad-2', 'nrt-1'],
  limits: {
    requestsPerMinute: 1200,
    burst: 150,
    retries: {
      attempts: 3,
      backoffMs: 250,
      jitter: true,
    },
  },
}

export function Example() {
  return (
    <JsonViewer
      label="deployment.json"
      data={payload}
      defaultExpandDepth={1}
      maxHeight={260}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `data` | `JsonValue` | Required | Object, array or primitive to inspect. Circular references render safely as `[Circular -> $.path]` and serialize without throwing. |
| `label` | `string` | — | Optional title shown in the header and used to name the region and search filter. |
| `defaultExpandDepth` | `number` | `2` | Number of nested branch levels expanded on first render (`0` collapses all branches; `Infinity` expands all). |
| `searchable` | `boolean` | `true` | Shows the filter input in the header to highlight and isolate matching keys and values. |
| `rootName` | `string` | — | Optional key name wrapping the top-level object or array in a single collapsible root row. |
| `maxHeight` | `number \| string` | — | Caps the tree viewport height and enables scrolling when content overflows. |
| `onCopy` | `(payload: JsonCopyPayload) => void` | — | Runs with `{ kind, path, text }` after a row's path or serialized value is copied to the clipboard. |

## Keyboard and accessibility

Tab moves through the filter input, the Expand all and Collapse all toolbar buttons, the active tree row and that row's Copy path and Copy value actions. Pressing Escape inside a nonempty filter clears it. Inside the `role="treegrid"` viewport, Up and Down arrows move between visible rows, Right expands a collapsed object or array (or steps into its first child), Left collapses an open branch (or moves to its parent), Enter or Space toggles the current branch, Home and End jump to the first and last visible rows, and `*` expands sibling branches at the same level. From a row's copy buttons, Escape returns focus to the row cell. Value types stay monochrome and distinguish themselves through weight, italics, quoting and compact badges so legibility never relies on color. Copy confirmations and bulk expand/collapse actions announce once in a polite `role="status"` region.

## Motion

The inspector stays still at rest. Branch carets rotate over 120 ms when toggled, press feedback compresses button icons inside fixed targets, and copy confirmations resolve briefly to a check mark for 1.8 seconds. Reduced motion removes caret rotation, press compression and icon transitions.

## Related

[Code block](/components/code-block) · [Tree view](/components/tree-view) · [Log viewer](/components/log-viewer)
