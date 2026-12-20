# Command menu

Search for an action and run it from the keyboard.

## Usage

```tsx
import { useState } from 'react'
import { Command, FilePlus, GitBranch, LayoutGrid, Settings2 } from 'lucide-react'
import { Button, CommandMenu } from '@desolium/iris'

const commands = [
  {
    label: 'Switch branch',
    icon: <GitBranch size={16} />,
    group: 'Project',
    keywords: ['git', 'checkout'],
  },
  {
    label: 'New file',
    icon: <FilePlus size={16} />,
    group: 'Project',
    keywords: ['create'],
  },
  {
    label: 'Open settings',
    icon: <Settings2 size={16} />,
    group: 'Workspace',
    keywords: ['preferences'],
  },
  {
    label: 'View library',
    icon: <LayoutGrid size={16} />,
    group: 'Workspace',
    keywords: ['assets'],
  },
]
export function Example() {
  const [choice, choose] = useState('')
  return (
    <div
      className="iris"
      style={{ display: 'grid', justifyItems: 'center', gap: 8, paddingTop: 28 }}
    >
      <CommandMenu
        trigger={
          <Button>
            <Command size={16} />
            Open commands
          </Button>
        }
        label="Workspace commands"
        items={commands.map((command) => ({
          ...command,
          onSelect: () => choose(command.label),
        }))}
      />
      <div
        className="ir-muted"
        role="status"
        style={{ display: 'flex', minHeight: 20, fontSize: 13 }}
      >
        {choice && (
          <span key={choice} className="ir-change">
            Selected {choice.toLowerCase()}
          </span>
        )}
      </div>
    </div>
  )
}
```

Group commands by intent and supply keywords for alternative terms. Bind global shortcuts at the app level. Include an ordinary button for people who do not use shortcuts.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the dialog and search input. |
| `trigger` | `ReactElement` | — | Opener for pointer and keyboard. |
| `items` | `readonly CommandAction[]` | Required | Unique label per group and `onSelect`. Optional `group`, `keywords`, `icon`, `shortcut`, `danger` and `disabled`. |
| `placeholder` | `string` | Search commands… | Search hint. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when visibility changes. |

## Keyboard and accessibility

The search input receives focus on open and carries `label` as its accessible name, with a soft focus halo on the dialog frame instead of an inner input ring. Typing filters immediately. Up and Down move the active row (looping at the ends). Enter runs the selected command. Escape closes the menu and returns focus to the opener unless focus has already moved elsewhere. Tab reaches the Esc close button, where Enter dismisses the menu without running an action.

## Motion

The panel rises 10 px and sharpens from 6 px of blur over 220 ms. Typing or pressing inside ends the entrance immediately so the query stays sharp from the first keystroke. The query stays anchored as results change. Reopening starts with an empty, focused search field even while the previous backdrop fades over 140 ms. Reduced motion skips travel and blur.

## Related

[Search field](/components/search-field) · [Dropdown menu](/components/dropdown-menu)
