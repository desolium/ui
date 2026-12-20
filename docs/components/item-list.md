# Item list

Scan, select and open records from a dense list built for the keyboard.

## Usage

```tsx
import { useState } from 'react'
import { CircleAlert, CircleCheck, FileText, ListChecks } from 'lucide-react'
import { Badge, ItemList, type ItemListItem } from '@desolium/iris'

const initial: ItemListItem[] = [
  {
    id: 'export',
    title: 'Fix audio clipping',
    description: 'Clamp output peaks above 0 dB.',
    meta: '4m',
    unread: true,
    icon: <CircleAlert size={14} />,
    tone: 'caution',
    status: <Badge status="building">Review</Badge>,
  },
  {
    id: 'focus',
    title: 'Restore popover focus',
    description: 'Return trigger focus on Escape.',
    meta: '18m',
    unread: true,
    icon: <CircleCheck size={14} />,
    tone: 'positive',
    status: <Badge status="ready" />,
  },
  {
    id: 'contrast',
    title: 'Audit light borders',
    description: 'Check panel contrast at 200% zoom.',
    meta: '1h',
    icon: <ListChecks size={14} />,
  },
  {
    id: 'notes',
    title: 'Draft v1.4 release notes',
    description: 'Summarize API changes for changelog.',
    meta: '3h',
    icon: <FileText size={14} />,
  },
]

export function Example() {
  const [items, setItems] = useState(initial)
  const [active, setActive] = useState('export')
  const [selected, setSelected] = useState<string[]>([])

  function openItem(id: string) {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, unread: false } : item)))
  }

  return (
    <ItemList
      label="Review queue"
      items={items}
      value={active}
      onValueChange={setActive}
      onOpen={openItem}
      selectable
      selected={selected}
      onSelectedChange={setSelected}
    />
  )
}
```

Use `ItemList` for an inbox, triage queue or master list paired with a reader pane. Set `tone` on an item only when its icon needs state color; without `tone`, rows stay monochrome.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the list or grid. |
| `items` | `readonly ItemListItem[]` | Required | Records with `id`, `title`, optional `description`, `meta`, `icon`, `tone` (`'info' \| 'positive' \| 'caution' \| 'critical'`), `unread`, `status` and `disabled`. |
| `value` | `string` | — | Controlled id of the active row. |
| `defaultValue` | `string` | `''` | Initial active row id when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when the active row changes by click or keyboard navigation. |
| `onOpen` | `(id: string) => void` | — | Called when the user presses Enter on a row or double-clicks it. |
| `selectable` | `boolean` | `false` | Enables row checkboxes and multi-row range selection. |
| `selected` | `readonly string[]` | — | Controlled list of checked row ids when `selectable` is set. |
| `defaultSelected` | `readonly string[]` | `[]` | Initial checked row ids when uncontrolled. |
| `onSelectedChange` | `(selected: string[]) => void` | — | Called with the updated list of checked row ids. |
| `empty` | `ReactNode` | `'No items'` | Content shown inside the container when `items` is empty. |
| `actions` | `(id: string) => readonly Action[]` | — | Menu of one row, opened by right click, long press or Shift+F10. Keep every action reachable from an ordinary control too. |
| `plain` | `boolean` | `false` | Fills a pane without a frame of its own. Icons lose their tile and a checkbox takes the icon's place on hover or selection. |

## Keyboard and accessibility

When `selectable` is false, the container uses `role="listbox"` with `role="option"` rows so `aria-selected` reflects the active item. When `selectable` is true, it switches to `role="grid"` with `aria-multiselectable="true"`, `role="row"` entries and separate `role="gridcell"` columns for the checkbox button and record content so interactive checkboxes are never nested inside an option. A single roving `tabindex` keeps the whole list to one Tab stop. Press ArrowDown, ArrowUp, J or K to move the active row while skipping disabled items, Home and End to jump to the first and last enabled rows, ArrowLeft and ArrowRight to step between the content cell and checkbox in selectable grids, Space to toggle selection (Shift+Space or Shift+click selects a range), and Enter to open the active row. Moving the active row adjusts only the list's internal scroll position without scrolling the page. Checkboxes stay visible on touch devices, in forced-colors mode, when any row is checked, and on row hover or focus. Unread rows pair a monochrome dot with screen-reader text (`Unread:`).

## Motion

`ItemList` stays still at rest with quiet radial light behind unread and active rows. Activating a row or toggling a checkbox softens the inner label or box briefly while keeping the hit target fixed, slides the leading active marker into place over 120 ms and traces the checkmark over 200 ms. Checkboxes fade cleanly in place without shifting adjacent text, and the empty state resolves over 120 ms. Reduced motion via the system preference or `data-motion="reduced"` disables all transitions, blur and checkmark travel.

## Related

[Split view](/components/split-view) · [Data table](/components/data-table) · [Notification list](/components/notification-list)
