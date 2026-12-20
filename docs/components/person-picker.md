# Person picker

Assign one or more people from a searchable list with initials avatars and overflow counts.

## Usage

```tsx
import { useState } from 'react'
import { PersonPicker, type PersonOption } from '@desolium/iris'

const team: PersonOption[] = [
  { value: 'nadia', name: 'Nadia Patel', detail: 'Product' },
  { value: 'daniel', name: 'Daniel Okafor', detail: 'Engineering' },
  { value: 'sofia', name: 'Sofia Conti', detail: 'Design' },
  { value: 'tomas', name: 'Tomas Novak', detail: 'Frontend' },
  { value: 'hannah', name: 'Hannah Park', detail: 'QA' },
  { value: 'ben', name: 'Ben Alvarez', detail: 'Operations' },
]

export function Example() {
  const [owner, setOwner] = useState(['nadia'])
  const [reviewers, setReviewers] = useState(['daniel', 'sofia', 'tomas', 'hannah', 'ben'])

  return (
    <div className="iris ir-stack" style={{ gap: 12 }}>
      <div className="ir-field" style={{ gap: 4 }}>
        <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--iris-muted)' }}>Owner</span>
        <PersonPicker
          label="Owner"
          people={team}
          value={owner}
          onValueChange={setOwner}
        />
      </div>
      <div className="ir-field" style={{ gap: 4 }}>
        <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--iris-muted)' }}>Reviewers</span>
        <PersonPicker
          label="Reviewers"
          people={team}
          value={reviewers}
          onValueChange={setReviewers}
          multiple
          placeholder="Assign reviewers"
        />
      </div>
    </div>
  )
}
```

By default the picker assigns one person and closes the list after a choice. Pass `multiple` to keep the list open while toggling several people, and set `max` to cap how many can be assigned at once. When a person's `avatar` URL fails to load, the picker falls back to their initials.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the trigger, popover and listbox. |
| `people` | `readonly PersonOption[]` | Required | People with unique `value`, `name`, optional `detail`, `avatar` URL and `disabled`. |
| `value` | `string[]` | — | Controlled list of assigned person values. |
| `defaultValue` | `string[]` | `[]` | Initial assigned values when uncontrolled. |
| `onValueChange` | `(value: string[]) => void` | — | Receives the updated array when people are assigned, toggled or unassigned. |
| `multiple` | `boolean` | `false` | Allows selecting several people without closing the popover on each choice. |
| `max` | `number` | — | Maximum number of assigned people; unselected entries disable once reached. |
| `placeholder` | `string` | `Assign` | Muted prompt shown when nobody is assigned. |
| `disabled` | `boolean` | `false` | Blocks opening the list and changing assignments. |
| `name` | `string` | — | Emits one hidden form input per assigned value. |

## Keyboard and accessibility

Activate the trigger with Enter, Space, Up or Down arrow to open the popover and focus the search input. Type to filter by name or `detail`, and move through matches with Up, Down, Home and End. Press Enter to choose the highlighted person; in single mode this closes the popover and returns focus to the trigger, while in `multiple` mode Space also toggles on an empty query and the list remains open. Assigned options show a checkmark and expose screen-reader text (`assigned`) distinct from the keyboard highlight. Press Backspace on an empty search input to remove the most recently assigned person. Tab reaches the **Unassign** button in the footer, which clears the assignment without triggering a list item; in single mode it closes the list and returns focus to the trigger, and in `multiple` mode it returns focus to the search input. Press Escape to close the list and return focus to the trigger. Decorative initials and stacked overflow counts are hidden from assistive technology while the trigger exposes the label and every assigned name.

## Motion

The floating panel resolves from 6 px of blur over 220 ms and finishes entrance immediately when typing or clicking begins so the search field stays sharp. Pressing the trigger softens its value and chevron inside a fixed target, its chevrons converge while open, updating the selection resolves the trigger summary over 120 ms, and selecting a person traces their checkmark in place. Reduced motion skips entrance blur, trigger resolve, chevron motion, check traces and press softening.

## Related

[Avatar group](/components/avatar-group) · [Combobox](/components/combobox) · [Multi select](/components/multi-select)
