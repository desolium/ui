# Checklist

Track onboarding or release preflight steps with a live completion counter, expandable item details, inline recovery actions and an optional completed-step filter.

## Usage

```tsx
import { useState } from 'react'
import { Checklist, type ChecklistItem } from '@desolium/iris'

const initialSteps: ChecklistItem[] = [
  {
    id: 'env',
    label: 'Verify production environment secrets',
    description: 'Confirm API keys and webhook signing secrets match the target environment.',
    done: true,
  },
  {
    id: 'migrations',
    label: 'Run database schema migrations',
    description: 'Apply pending SQL migrations in dry-run mode before promoting traffic.',
    done: true,
  },
  {
    id: 'bundle',
    label: 'Check production bundle size',
    description: 'Ensure the compressed client entry stays below the 120 KB budget.',
    done: true,
  },
  {
    id: 'smoke',
    label: 'Pass staging smoke checks',
    description: 'Run the automated health probes against staging edge nodes.',
    done: false,
  },
  {
    id: 'notes',
    label: 'Draft customer release notes',
    description: 'Summarize user-visible fixes for the changelog entry.',
    done: false,
    optional: true,
  },
]

export function Example() {
  const [items, setItems] = useState(initialSteps)

  function toggle(id: string, done: boolean) {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, done } : item)))
  }

  return (
    <Checklist
      title="Release preflight"
      items={items.map((item) =>
        item.id === 'smoke' && !item.done
          ? {
              ...item,
              action: {
                label: 'Run check',
                onClick: () => toggle('smoke', true),
              },
            }
          : item
      )}
      onToggle={toggle}
      defaultExpanded={['smoke']}
    />
  )
}
```

Omit `onToggle` to let the checklist manage completion internally from each item's initial `done` value.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Card heading and accessible section name. |
| `items` | `readonly ChecklistItem[]` | Required | Ordered steps (`id`, `label`, `description?`, `done?`, `optional?`, `disabled?`, `action?`). |
| `onToggle` | `(id: string, done: boolean) => void` | — | Controlled handler called when a step is toggled. When omitted, completion state is managed internally. |
| `description` | `string` | — | Optional supporting summary shown below the title. |
| `defaultExpanded` | `readonly string[]` | `[]` | Item IDs whose detail descriptions start expanded. |
| `showHideCompleted` | `boolean` | `true` | Shows the `"Hide completed"` toggle button in the header. |
| `hideCompleted` | `boolean` | — | Controlled state of the completed-step filter. |
| `defaultHideCompleted` | `boolean` | `false` | Initial uncontrolled state of the completed-step filter. |
| `onHideCompletedChange` | `(hidden: boolean) => void` | — | Called when `"Hide completed"` is toggled. |
| `plain` | `boolean` | `false` | Drops the outer frame and background when placed inside an existing panel. |

## Keyboard and accessibility

Tab moves through the optional `"Hide completed"` button, each step's checkbox, any inline action button and each expandable detail chevron. Space toggles a focused checkbox and Enter or Space activates action and expand controls. Every checkbox uses `role="checkbox"` with `aria-checked`, links expanded descriptions through `aria-describedby`, and keeps sibling action and expand buttons outside the checkbox control. When checking a row hides it under `"Hide completed"`, activating `"Show completed"` clears the empty state, or an inline action disappears after activation, focus moves cleanly to the next visible step or toggle so keyboard focus never drops to the document body. The slim progress bar exposes `role="progressbar"` with current completion values. When all required steps transition to complete, a labeled `"Ready"` status pill appears and a polite `role="status"` region announces completion once without repeating on initial mount.

## Motion

The card and progress track stay still on first render. Checking a step draws the check stroke over 120 ms and pops the check box once with `respond(..., 'pop')`, while the slim progress bar scales smoothly over 200 ms. Completing all required steps pops the completion counter and resolves the `"Ready"` label gently. Expanding a detail row rotates its chevron and resolves the description over 120 ms. Reduced motion snaps every state change immediately.

## Related

[Checkbox](/components/checkbox) · [Progress](/components/progress) · [Steps](/components/steps)
