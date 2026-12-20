# Tab bar

Switch, reorder, pin and close document tabs in a compact scrollable strip.

## Usage

```tsx
import { useRef, useState } from 'react'
import { FileCode, FileText, Home } from 'lucide-react'
import { TabBar, type TabBarItem } from '@desolium/iris'

const initialTabs: TabBarItem[] = [
  { id: 'home', label: 'Overview', icon: <Home size={14} />, pinned: true },
  { id: 'sheet', label: 'sheet.tsx', icon: <FileCode size={14} />, dirty: true },
  { id: 'tab-bar', label: 'tab-bar.tsx', icon: <FileCode size={14} /> },
  { id: 'notes', label: 'release-notes.md', icon: <FileText size={14} /> },
]

export function Example() {
  const [items, setItems] = useState<TabBarItem[]>(initialTabs)
  const [active, setActive] = useState('sheet')
  const counter = useRef(1)

  const current = items.find((item) => item.id === active)

  function handleClose(id: string) {
    setItems((prev) => {
      const idx = prev.findIndex((item) => item.id === id)
      const next = prev.filter((item) => item.id !== id)
      if (id === active && next.length > 0) {
        const fallback = next[Math.min(idx, next.length - 1)]
        setActive(fallback.id)
      }
      return next
    })
  }

  function handleAdd() {
    const num = counter.current++
    const id = `draft-${num}`
    setItems((prev) => [
      ...prev,
      { id, label: `untitled-${num}.tsx`, icon: <FileCode size={14} />, dirty: true },
    ])
    setActive(id)
  }

  return (
    <div className="iris ir-stack" style={{ gap: 8 }}>
      <TabBar
        label="Open documents"
        items={items}
        value={active}
        onValueChange={setActive}
        onClose={handleClose}
        onAdd={handleAdd}
        onReorder={(next) => setItems(next)}
      />
      <div className="ir-row" style={{ minHeight: 18, paddingInline: 2 }}>
        <span className="ir-muted" style={{ fontSize: 12 }}>
          {current ? `Active: ${current.label}${current.dirty ? ' (unsaved)' : ''}` : 'No open tabs'}
        </span>
        <span className="ir-value">{items.length} open</span>
      </div>
    </div>
  )
}
```

Use `TabBar` for dynamic document, editor or workspace tab strips where items can be added, closed, marked unsaved and dragged into a new order. For static view switching paired with inline panels, use [Tabs](/components/tabs).

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the tab strip. |
| `items` | `readonly TabBarItem[]` | Required | Ordered `{ id, label, icon?, dirty?, pinned?, closable?, disabled? }` tab definitions. |
| `value` | `string` | — | Controlled active tab `id`. |
| `defaultValue` | `string` | First enabled tab | Initial active tab when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when a tab becomes active. |
| `closable` | `boolean` | `true` | Default closability for non-pinned tabs when `onClose` is provided. |
| `onClose` | `(id: string) => void` | — | Called when a tab is closed via its close button, middle-click or Delete/Backspace. |
| `onAdd` | `() => void` | — | Renders a `+` button at the end of the strip and runs when activated. |
| `addLabel` | `string` | New tab | Accessible name and tooltip for the add-tab button. |
| `onReorder` | `(items: TabBarItem[], fromIndex: number, toIndex: number) => void` | — | Enables pointer drag and Alt+Arrow reordering within pinned or unpinned groups. |
| `closeOnDelete` | `boolean` | `true` | Allows pressing Delete or Backspace on a focused closable tab to close it. |
| `trailing` | `ReactNode` | — | Optional controls anchored at the trailing end of the strip. |

## Keyboard and accessibility

Tab reaches the strip as a single stop using roving focus on `role="tab"` buttons inside a horizontal `role="tablist"` (falling back to `role="group"` when empty). Left and Right arrows switch tabs in reading order (including right-to-left layouts), skipping disabled tabs and wrapping at the ends; Home and End jump to the first and last enabled tab. When `onReorder` is provided, Alt+Left and Alt+Right move the focused tab within its pinned or unpinned partition and announce the new position. Delete or Backspace closes the focused closable tab when `closeOnDelete` is enabled and shifts focus to the nearest remaining tab or the add button. Pinned and dirty states are included in each tab's accessible name, and touch screens keep close controls visible without hover.

## Motion

During a pointer drag, the grabbed tab follows the pointer 1:1 with zero blur while sibling tabs smoothly slide into their new slots over 200 ms. Releasing settles the dragged tab cleanly into its final position. Trying to reorder past the start or end of a partition gives a single 3 px edge lean. Vertical wheel scrolling scrolls overflowing tabs horizontally, with fade masks and chevron buttons appearing only while overflow exists. Reduced motion snaps all reorder and scroll updates immediately.

## Related

[Tabs](/components/tabs) · [Path bar](/components/path-bar) · [Toolbar](/components/toolbar)
