# Notification list

Review, read and dismiss recent notifications.

## Usage

```tsx
import { useState } from 'react'
import { Check, Cloud, MessageSquare, RotateCcw } from 'lucide-react'
import { Button, NotificationList, type NotificationItem } from '@desolium/iris'

const initial: NotificationItem[] = [
  {
    id: 'build',
    title: 'Build #284 ready',
    description: 'Orbit.wav exported to Studio.',
    time: '2m',
    unread: true,
    tone: 'positive',
    icon: <Check size={14} />,
  },
  {
    id: 'comment',
    title: 'Mae left a note',
    description: 'Trim the intro by half a beat.',
    time: '18m',
    unread: true,
    icon: <MessageSquare size={14} />,
  },
  {
    id: 'sync',
    title: 'Archive synced',
    description: '14 assets backed up.',
    time: '1h',
    unread: false,
    icon: <Cloud size={14} />,
  },
]

export function Example() {
  const [items, setItems] = useState(initial)

  function markRead(id: string) {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, unread: false } : item)))
  }

  function markAllRead() {
    setItems((list) => list.map((item) => ({ ...item, unread: false })))
  }

  function dismiss(id: string) {
    setItems((list) => list.filter((item) => item.id !== id))
  }

  return (
    <NotificationList
      label="Notifications"
      items={items}
      onRead={markRead}
      onReadAll={markAllRead}
      onDismiss={dismiss}
      empty={
        <div style={{ display: 'grid', justifyItems: 'center', gap: 12 }}>
          <span>All caught up</span>
          <Button size="small" onClick={() => setItems(initial)}>
            <RotateCcw size={14} />
            Restore
          </Button>
        </div>
      }
    />
  )
}
```

Pass formatted `time` strings from your application data; the list renders them as given without running an internal clock. Keep `items` controlled in parent state so reading, clearing and restoring stay in sync with the rest of the workspace.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible title shown in the header and used as the list name. |
| `items` | `readonly NotificationItem[]` | Required | Controlled array of items (`id`, `title`, `description?`, `time`, `unread?`, `icon?`, `tone?`, `onSelect?`). Optional `tone` (`'info' \| 'positive' \| 'caution' \| 'critical'`) colors only the item's icon while keeping text neutral. |
| `onRead` | `(id: string) => void` | — | Called when an unread item is activated. |
| `onReadAll` | `() => void` | — | Shows the Mark all read header button and runs when activated. |
| `onDismiss` | `(id: string) => void` | — | Shows a dismiss button on each row and runs after the row collapses. |
| `empty` | `ReactNode` | `'No notifications'` | Content shown inside the list body when `items` is empty. |

## Keyboard and accessibility

The header exposes the list title, a polite atomic unread count (`aria-live="polite"`, `aria-atomic="true"`) that announces the full count when it changes, and a Mark all read control that disables when zero items remain unread. Notifications render inside a semantic unordered list within a keyboard-focusable scrollable region (`tabindex="0"`), allowing arrow and page keys to scroll tall feeds. Each unread row pairs its monochrome dot with screen-reader text (`Unread:`), and an optional `tone` colors only the decorative icon so state is never communicated by color alone. Dismiss buttons stay visible and reachable by touch and keyboard. Dismissing an item immediately moves focus to the next row, then the previous row, and finally to the list container when no items remain.

## Motion

`NotificationList` renders still on mount and stays still at rest with soft monochrome radial light behind unread rows and the active row. Pressing a row, Mark all read or a dismiss button softens and compresses the inner label or icon while keeping the hit target fixed. Marking an item read dissolves its unread dot into mist over 200 ms; Mark all read dissolves all unread dots one after the other within 240 ms in total. Whenever the unread count changes, the count badge pops once and resolves the new number in place over 120 ms. Dismissing a row softens and collapses its height over 120 ms before notifying the parent to remove it, and the empty view resolves gently when cleared. When reduced motion is enabled through the system preference or `data-motion="reduced"`, dot dissolves, count pops, blur and collapse are skipped.

## Related

[Toast](/components/toast) · [Badge](/components/badge) · [Empty state](/components/empty-state)
