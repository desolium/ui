# Property list

Read the details of a record and change editable fields in place.

## Usage

```tsx
import { useState } from 'react'
import {
  Calendar,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock3,
  Hash,
  OctagonAlert,
  SignalHigh,
  SignalLow,
  SignalMedium,
  User,
} from 'lucide-react'
import { PropertyList, type PropertyOption } from '@desolium/iris'

const statuses: PropertyOption[] = [
  { value: 'backlog', label: 'Backlog', icon: <CircleDashed size={14} /> },
  { value: 'in-progress', label: 'In progress', icon: <Clock3 size={14} />, tone: 'info' },
  { value: 'in-review', label: 'In review', icon: <CircleDot size={14} /> },
  { value: 'done', label: 'Done', icon: <CircleCheck size={14} />, tone: 'positive' },
]

const priorities: PropertyOption[] = [
  { value: 'low', label: 'Low', icon: <SignalLow size={14} /> },
  { value: 'medium', label: 'Medium', icon: <SignalMedium size={14} /> },
  { value: 'high', label: 'High', icon: <SignalHigh size={14} />, tone: 'caution' },
  { value: 'urgent', label: 'Urgent', icon: <OctagonAlert size={14} />, tone: 'critical' },
]

const owners: PropertyOption[] = [
  { value: 'maya', label: 'Maya Lin' },
  { value: 'david', label: 'David Okafor' },
  { value: 'hana', label: 'Hana Sato' },
  { value: 'unassigned', label: 'Unassigned' },
]

export function Example() {
  const [status, setStatus] = useState('in-progress')
  const [priority, setPriority] = useState('high')
  const [owner, setOwner] = useState('maya')

  return (
    <PropertyList
      label="Issue details"
      items={[
        {
          id: 'status',
          label: 'Status',
          icon: <CircleDot size={14} />,
          options: statuses,
          selected: status,
          onSelect: setStatus,
        },
        {
          id: 'priority',
          label: 'Priority',
          icon: <SignalHigh size={14} />,
          options: priorities,
          selected: priority,
          onSelect: setPriority,
        },
        {
          id: 'owner',
          label: 'Owner',
          icon: <User size={14} />,
          options: owners,
          selected: owner,
          onSelect: setOwner,
        },
        {
          id: 'due',
          label: 'Due date',
          icon: <Calendar size={14} />,
          value: 'May 14, 2026',
        },
        {
          id: 'id',
          label: 'ID',
          icon: <Hash size={14} />,
          value: <code>ISS-418</code>,
          copy: 'ISS-418',
        },
      ]}
    />
  )
}
```

Pass `options` for rows edited from a menu, `href` for linked values and `copy` for values that need a quick copy button. Add an optional `tone` (`'info' | 'positive' | 'caution' | 'critical'`) to an option to color its icon in the trigger and menu, or to a read-only item to show a quiet toned marker beside neutral text. Rows without `tone` stay monochrome, and `columns={2}` splits the list into two aligned columns on wider panels before collapsing back to one column when space narrows.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the semantic description list. |
| `items` | `readonly PropertyItem[]` | Required | Ordered rows (`id`, `label`, `icon?`, `value?`, `tone?`, `options?`, `selected?`, `onSelect?`, `copy?`, `href?`), where each option accepts `value`, `label`, `icon?` and optional `tone?`. |
| `columns` | `1 \| 2` | `1` | Number of columns; two columns collapse automatically below 460 px. |
| `labelWidth` | `number \| string` | `'88px'` | Width of the label column, clamped so values stay readable on narrow panels. |
| `plain` | `boolean` | `false` | Drops the frame and background for content that already sits on a panel. |

## Keyboard and accessibility

The list renders as a semantic `<dl>` with `<dt>` labels and `<dd>` values aligned on one column and shared baseline so wrapping values never push adjacent labels. Editable rows render a quiet menu button named by both its row label and current value; Enter, Space or ArrowDown opens a radio menu where Up and Down move through choices, Enter confirms and Escape closes and returns focus to the button. Optional `tone` colors only the icon or state marker while keeping labels and values neutral so meaning never relies on color alone. Link rows use native anchors, read-only rows remain plain selectable text and copy rows expose a `Copy <label>` button paired with a polite `role="status"` region that announces `Copied`. Interactive controls keep a misty patch on focus and forced-colors outlines.

## Motion

`PropertyList` stays still at rest. Pressing a row menu button, copy button or link softens its inner label or icon while keeping the hit target fixed. Opening an option menu expands and sharpens the floating surface over 220 ms while rotating the chevron, and choosing a new option resolves only the updated value label over 120 ms. Clicking copy resolves the check mark and `Copied` status in place over 120 ms before resetting after two seconds. Reduced motion removes panel travel, blur, scaling and rotation.

## Related

[Inline edit](/components/inline-edit) · [Copy field](/components/copy-field) · [Dropdown menu](/components/dropdown-menu)
