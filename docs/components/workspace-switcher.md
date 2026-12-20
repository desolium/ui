# Workspace switcher

Switch between projects or teams from one compact menu.

## Usage

```tsx
import { useState } from 'react'
import { WorkspaceSwitcher, type WorkspaceOption } from '@desolium/iris'

const initial: WorkspaceOption[] = [
  { value: 'core-api', label: 'Core API', detail: '14 services' },
  { value: 'web-app', label: 'Web App', detail: '8 contributors' },
  { value: 'docs', label: 'Documentation', detail: '3 languages' },
]

export function Example() {
  const [projects, setProjects] = useState(initial)
  const [current, setCurrent] = useState('core-api')

  function createProject() {
    const next = projects.length + 1
    const value = `project-${next}`
    setProjects((list) => [...list, { value, label: `Project ${next}`, detail: 'Just created' }])
    setCurrent(value)
  }

  return (
    <WorkspaceSwitcher
      label="Project"
      options={projects}
      value={current}
      onValueChange={setCurrent}
      onCreate={createProject}
      createLabel="New project"
    />
  )
}
```

Each option displays a neutral monogram tile built from one or two initials, or a custom `icon` when provided. Search turns on automatically when more than six options are present and can be overridden with `searchable`.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the trigger, popover and option list. |
| `options` | `readonly WorkspaceOption[]` | Required | Choices with unique `value`, `label`, optional `detail`, `icon` and `disabled`. |
| `value` | `string` | — | Controlled selected workspace value. |
| `defaultValue` | `string` | First enabled option | Initial selected workspace value when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when the user chooses a different workspace. |
| `onCreate` | `() => void` | — | Renders a creation action at the bottom of the menu and runs when activated. |
| `createLabel` | `string` | `'New workspace'` | Label for the footer creation button when `onCreate` is set. |
| `searchable` | `boolean` | `options.length > 6` | Shows a filter input above the list to search by name or detail. |
| `disabled` | `boolean` | `false` | Blocks opening the menu and switching workspaces. |
| `size` | `'small' \| 'medium'` | `'medium'` | `small` keeps the name on one 32 px line and leaves details to the menu. |
| `plain` | `boolean` | `false` | Drops the frame for a switcher that heads a sidebar. |

## Keyboard and accessibility

Activate the trigger with Enter, Space, ArrowDown or ArrowUp to open the popover. When `searchable` is enabled, focus moves directly to the filter input so typing narrows options by name or detail on the first keystroke; otherwise focus moves to the option list so ArrowDown, ArrowUp, Home and End step immediately through choices with looping. Press Enter to choose the highlighted workspace and close the menu, or Tab to reach the optional creation action in the footer. Choosing a workspace or pressing Escape closes the popover and returns focus to the trigger. The current option shows a checkmark and exposes screen-reader text (`current`) distinct from the keyboard highlight, while the trigger renders a single border contour and halo on focus with a system outline preserved in forced-colors mode.

## Motion

Opening resolves the floating panel from 6 px of blur over 220 ms and finishes the entrance immediately as soon as typing or pointer input begins. The trigger content softens briefly on press while its chevrons converge as the menu opens. Switching workspaces resolves the new monogram, name and detail in place over 120 ms and draws the checkmark in the open list. Reduced motion disables panel blur, chevron movement, press softening and label resolve transitions.

## Related

[Sidebar](/components/sidebar) · [Select](/components/select) · [Combobox](/components/combobox)
