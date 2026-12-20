# Dropdown menu

Group related actions behind one button.

## Usage

```tsx
import { useState } from 'react'
import { Check, ChevronDown, FilePlus, GitBranch, Layers, Plus } from 'lucide-react'
import { Button, DropdownMenu } from '@desolium/iris'

const creationActions = [
  { label: 'New file', icon: <FilePlus size={16} />, result: 'Draft file created' },
  { label: 'New project', icon: <Layers size={16} />, result: 'Project created' },
  { label: 'New branch', icon: <GitBranch size={16} />, result: 'New branch created' },
]
export function Example() {
  const [message, set] = useState('')
  return (
    <div
      className="iris"
      style={{ display: 'grid', justifyItems: 'center', gap: 8, paddingTop: 28 }}
    >
      <DropdownMenu
        align="center"
        label="Create"
        trigger={
          <Button>
            <Plus size={16} />
            Create
            <ChevronDown size={16} />
          </Button>
        }
        items={creationActions.map(({ result, ...action }) => ({
          ...action,
          onSelect: () => set(result),
        }))}
      />
      <div
        className="ir-muted"
        role="status"
        style={{ display: 'flex', minHeight: 20, fontSize: 13 }}
      >
        {message && (
          <span key={message} className="ir-change">
            <Check size={14} />
            {message}
          </span>
        )}
      </div>
    </div>
  )
}
```

Lead each action with a verb. Shortcut text is a hint; bind the actual shortcut separately. Use Select for a lasting value.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the menu. |
| `trigger` | `ReactElement` | Required | One button that forwards its ref and event handlers. |
| `items` | `readonly Action[]` | Required | Entries with a unique `label` and `onSelect` callback. Optional `icon`, `shortcut`, `disabled`, `checked` for a choice, `danger` for a destructive action and `divided` for a line above. |
| `align` | `'start' \| 'center' \| 'end'` | end | Horizontal placement relative to the trigger. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when visibility changes. |

## Keyboard and accessibility

Open with Enter, Space or Down Arrow. Move across enabled items with Up, Down (wrapping at the ends), Home, End or by typing the start of a label. Enter or Space activates the highlighted item. Escape closes the menu and returns focus to the trigger unless focus has already moved to another control.

## Motion

The panel expands from its trigger and sharpens from 6 px of blur over 220 ms. Moving between rows shifts the indicator bar into place. Pressing an item softens its icon and label while the focus edge stays sharp. Escape releases focus immediately so Enter can reopen the menu right away. Reduced motion removes travel and blur.

## Related

[Select](/components/select) · [Command menu](/components/command-menu)
