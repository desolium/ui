# Split view

Place two resizable panes side by side or stacked vertically, separated by a draggable divider.

## Usage

```tsx
import { useState } from 'react'
import { FileCode, FileText } from 'lucide-react'
import { SplitView } from '@desolium/iris'

const files = [
  {
    name: 'notes.md',
    kind: 'doc',
    body: 'Install dependencies with npm ci, then run npm run build to verify types and output.',
  },
  {
    name: 'index.ts',
    kind: 'code',
    body: 'export function start(port = 8080) {\n  return { port, ready: true }\n}',
  },
  {
    name: 'config.ts',
    kind: 'code',
    body: 'export const config = {\n  port: 8080,\n  timeoutMs: 5000,\n}',
  },
  {
    name: 'tasks.md',
    kind: 'doc',
    body: 'Check dark and light contrast at narrow widths before tagging the next release.',
  },
] as const

export function Example() {
  const [selected, setSelected] = useState<(typeof files)[number]['name']>(files[0].name)
  const file = files.find((item) => item.name === selected) ?? files[0]

  return (
    <div style={{ width: '100%', height: 172 }}>
      <SplitView
        label="Resize file list"
        defaultValue={42}
        min={24}
        max={72}
        collapsible
        start={
          <div style={{ padding: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {files.map((item) => {
              const active = item.name === file.name
              return (
                <button
                  key={item.name}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => setSelected(item.name)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    width: '100%',
                    height: 32,
                    paddingInline: 8,
                    borderRadius: 'var(--iris-small)',
                    textAlign: 'start',
                    fontSize: 12,
                    fontWeight: active ? 540 : 460,
                    color: active ? 'var(--iris-text)' : 'var(--iris-muted)',
                    background: active ? 'var(--iris-line)' : 'transparent',
                    minWidth: 0,
                  }}
                >
                  {item.kind === 'code' ? (
                    <FileCode size={14} aria-hidden="true" />
                  ) : (
                    <FileText size={14} aria-hidden="true" />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.name}
                  </span>
                </button>
              )
            })}
          </div>
        }
        end={
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span
              style={{
                fontFamily: 'var(--iris-mono)',
                fontSize: 11,
                fontWeight: 500,
                color: 'var(--iris-muted)',
              }}
            >
              {file.name}
            </span>
            <p
              style={{
                margin: 0,
                fontSize: 12,
                lineHeight: '18px',
                color: 'var(--iris-body)',
                whiteSpace: file.kind === 'code' ? 'pre-wrap' : 'normal',
                fontFamily: file.kind === 'code' ? 'var(--iris-mono)' : 'var(--iris-font)',
              }}
            >
              {file.body}
            </p>
          </div>
        }
      />
    </div>
  )
}
```

Set `orientation="vertical"` to stack the start and end panes top to bottom. Enable `collapsible` so dragging past half of `min` or pressing Enter on the divider collapses the start pane and restores its previous size.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the separator divider. |
| `start` | `ReactNode` | Required | Content rendered inside the start (left, or top when vertical) pane. |
| `end` | `ReactNode` | Required | Content rendered inside the end (right, or bottom when vertical) pane. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | Arrangement of the two panes. Horizontal places panes side by side with a vertical divider; vertical stacks them with a horizontal divider. |
| `value` | `number` | — | Controlled start pane size as a percentage (`0` when collapsed). |
| `defaultValue` | `number` | `50` | Initial uncontrolled start pane size in percent, clamped to `min` and `max`. Also used as the double-click reset target. |
| `onValueChange` | `(value: number) => void` | — | Receives the updated start pane percentage on drag, keyboard adjustment, collapse or reset. |
| `min` | `number` | `15` | Minimum open size of the start pane in percent. |
| `max` | `number` | `85` | Maximum size of the start pane in percent. |
| `collapsible` | `boolean` | `false` | Allows dragging well below `min` or pressing Enter on the divider to collapse the start pane to `0%` and restore its last open size. |
| `plain` | `boolean` | `false` | Drops the frame and background for content that already sits on a panel. |

## Keyboard and accessibility

The divider renders as a focusable `role="separator"` with `aria-label`, `aria-orientation` (`vertical` for horizontal splits, `horizontal` for vertical splits), `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` and `aria-controls` pointing to the start pane. Left and Right arrows (or Up and Down when vertical) resize by 2%, Shift plus an arrow resizes by 10%, Home and End jump to the lower and upper limits, and double-clicking resets to the default size. In right-to-left layouts, horizontal dragging and Left/Right arrow keys invert automatically so visual movement always matches the pointer or arrow direction. When `collapsible` is enabled, Enter toggles between `0%` and the last open size, and the collapsed start pane becomes `inert` and hidden from assistive technology while the divider remains reachable at the edge.

## Motion

During a pointer drag, the panes resize with no transition so the divider tracks the pointer on every frame, while an overlay shield and disabled pane pointer events prevent iframes or text selection from interrupting the drag. Discrete resets on double-click and collapse toggles on Enter ease smoothly over 200 ms. Hovering, focusing or dragging brightens the 1 px hairline and raises a soft radial glow around the centered grip pill, staying completely still at rest. All transitions disable under `data-motion="reduced"` and `prefers-reduced-motion`.

## Related

[Sidebar](/components/sidebar) · [Item list](/components/item-list) · [Comparison](/components/comparison)
