# Context menu

Offer commands directly on the item they affect.

## Usage

```tsx
import { useState } from 'react'
import { Copy, Film, RotateCcw } from 'lucide-react'
import { ContextMenu } from '@desolium/iris'

export function Example() {
  const [clip, setClip] = useState('Clip 01')
  return (
    <ContextMenu
      label="Clip actions"
      items={[
        { label: 'Duplicate', icon: <Copy size={15} />, onSelect: () => setClip('Clip 01 copy') },
        {
          label: 'Restore original',
          icon: <RotateCcw size={15} />,
          disabled: clip === 'Clip 01',
          onSelect: () => setClip('Clip 01'),
        },
      ]}
    >
      <Film size={16} aria-hidden />
      <span key={clip} className="ir-change">
        {clip}
      </span>
    </ContextMenu>
  )
}
```

Keep essential actions reachable from ordinary controls or a menu button too, since right-click targets are invisible until discovered.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the menu and screen-reader hint on the trigger. |
| `items` | `readonly Action[]` | Required | Commands with a unique `label` and `onSelect` callback. Optional `icon`, `shortcut`, `disabled`, `checked` for a choice, `danger` for a destructive action and `divided` for a line above. |
| `children` | `ReactNode` | Required | Content rendered inside the context target. |
| `onOpenChange` | `(open: boolean) => void` | — | Reports visibility changes. |

`ContextMenuArea` takes the same props around one existing element, such as a card or a table row. The element keeps its own role, focus and click.

## Keyboard and accessibility

Right-click opens the menu at the pointer. Touch and keyboard users can activate the target with Click, Enter, Space, the ContextMenu key or Shift+F10, which opens the menu 8 px below the target. Up, Down (wrapping at the ends), Home, End and type-ahead move across enabled items; Enter runs the highlighted item. Escape closes the menu and returns focus to the target unless focus has already moved elsewhere.

## Motion

The menu opens from the interaction point and resolves 6 px of blur over 220 ms while staying within 16 px of every viewport edge. Moving between rows shifts the indicator bar, and pressing an item softens its label and icon. Closing fades over 140 ms when unfocused and releases focus immediately on Escape. Reduced motion removes travel and blur.

## Related

[Dropdown menu](/components/dropdown-menu) · [Split button](/components/split-button)
