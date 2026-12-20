# Menubar

Keep application commands in a row of menus.

## Usage

```tsx
import { useState } from 'react'
import { Copy, FilePlus, Maximize2, Redo2, Share, Trash2, Undo2 } from 'lucide-react'
import { Menubar } from '@desolium/iris'

export function Example() {
  const [last, setLast] = useState('Ready')
  const [grid, setGrid] = useState(true)
  const [rulers, setRulers] = useState(false)

  return (
    <div className="iris" style={{ display: 'grid', justifyItems: 'center', gap: 12, width: '100%' }}>
      <Menubar
        label="Application menu"
        menus={[
          {
            label: 'File',
            items: [
              { label: 'New canvas', icon: <FilePlus size={15} />, shortcut: '⌘N', onSelect: () => setLast('New canvas') },
              {
                label: 'Export',
                icon: <Share size={15} />,
                items: [
                  { label: 'PNG image', onSelect: () => setLast('Export PNG') },
                  { label: 'SVG vector', onSelect: () => setLast('Export SVG') },
                ],
              },
              { separator: true },
              { label: 'Delete draft', icon: <Trash2 size={15} />, danger: true, onSelect: () => setLast('Delete draft') },
            ],
          },
          {
            label: 'Edit',
            items: [
              { label: 'Undo', icon: <Undo2 size={15} />, shortcut: '⌘Z', onSelect: () => setLast('Undo') },
              { label: 'Redo', icon: <Redo2 size={15} />, shortcut: '⇧⌘Z', onSelect: () => setLast('Redo') },
              { separator: true },
              { label: 'Duplicate', icon: <Copy size={15} />, shortcut: '⌘D', onSelect: () => setLast('Duplicate') },
            ],
          },
          {
            label: 'View',
            items: [
              {
                label: 'Show grid',
                checked: grid,
                onSelect: () => {
                  const next = !grid
                  setGrid(next)
                  setLast(next ? 'Grid on' : 'Grid off')
                },
              },
              {
                label: 'Show rulers',
                checked: rulers,
                onSelect: () => {
                  const next = !rulers
                  setRulers(next)
                  setLast(next ? 'Rulers on' : 'Rulers off')
                },
              },
              { separator: true },
              { label: 'Zoom to fit', icon: <Maximize2 size={15} />, shortcut: '⌘0', onSelect: () => setLast('Zoom to fit') },
            ],
          },
        ]}
      />
      <div className="ir-muted" role="status" aria-live="polite" style={{ fontSize: 13 }}>
        Last command:{' '}
        <span key={last} className="ir-value ir-change">
          {last}
        </span>
      </div>
    </div>
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the menubar. |
| `menus` | `readonly MenubarMenu[]` | Required | Top-level menus with a `label`, `items` array and optional `disabled` flag. |

Each entry in `items` is either `{ separator: true }` or a command with `label` and optional `icon`, `shortcut`, `disabled`, `danger`, `checked`, `onSelect` and nested `items` for a submenu.

## Keyboard and accessibility

Tab reaches the menubar as one stop. Left and Right arrows move between top-level menus, and Home and End jump to either end; in right-to-left layouts horizontal arrows follow the visual reading order. Enter, Space or Down arrow opens the focused menu. Inside a menu, Up and Down loop between items, Right opens a submenu (Left in right-to-left), Left returns from a submenu or switches to the previous menu, type-ahead jumps to matching labels and Escape closes the menu and restores focus to its trigger unless focus has already moved elsewhere. Items with a boolean `checked` value use `menuitemcheckbox` and expose `aria-checked`.

## Motion

Menu panels expand from their trigger and sharpen over 220 ms, resolving immediately if you press or type before entry finishes. Pressing a trigger or command softens its inner label while the target and focus edge stay fixed. Reduced motion disables panel travel, blur and press scaling.

## Related

[Dropdown menu](/components/dropdown-menu) · [Toolbar](/components/toolbar)
