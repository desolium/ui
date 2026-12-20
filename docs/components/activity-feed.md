# Activity feed

Follow who changed what, grouped by day.

## Usage

```tsx
import { useState } from 'react'
import { GitCommitHorizontal, GitPullRequest } from 'lucide-react'
import { ActivityFeed, type ActivityGroup } from '@desolium/iris'

const initialGroups: ActivityGroup[] = [
  {
    label: 'Today',
    items: [
      {
        id: 'act-4',
        actor: 'Maya Lin',
        action: 'changed status to',
        target: 'In review',
        time: '2m',
        icon: <GitPullRequest size={12} />,
        tone: 'info',
      },
      {
        id: 'act-3',
        actor: 'David Okafor',
        action: 'left a note',
        time: '18m',
        detail: 'Looks ready once the WebKit retry passes.',
      },
    ],
  },
  {
    label: 'Yesterday',
    items: [
      {
        id: 'act-2',
        actor: 'Hana Sato',
        action: 'linked',
        target: 'PR #412',
        href: '#pr-412',
        time: '1d',
        icon: <GitCommitHorizontal size={12} />,
      },
      {
        id: 'act-1',
        actor: 'Maya Lin',
        action: 'created',
        target: 'ISS-418',
        time: '1d',
      },
    ],
  },
]

const earlierGroup: ActivityGroup = {
  label: 'May 11',
  items: [
    {
      id: 'act-0',
      actor: 'David Okafor',
      action: 'attached',
      target: 'repro-trace.json',
      time: '3d',
    },
  ],
}

export function Example() {
  const [groups, setGroups] = useState(initialGroups)
  const [hasMore, setHasMore] = useState(true)

  function loadMore() {
    setGroups((current) => [...current, earlierGroup])
    setHasMore(false)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', maxHeight: 220 }}>
      <ActivityFeed
        label="Issue activity"
        groups={groups}
        onLoadMore={hasMore ? loadMore : undefined}
      />
    </div>
  )
}
```

Pass formatted `time` strings from your application data; the feed renders them as given without running an internal clock. Entries with an `icon` render it inside the timeline node, while entries without an icon derive initials from `actor` or show a quiet dot when neither is provided. Add an optional `tone` (`'info' | 'positive' | 'caution' | 'critical'`) to color an item's node icon or mark while keeping the surrounding copy neutral.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the feed region and hidden section heading. |
| `groups` | `readonly ActivityGroup[]` | Required | Ordered day groups (`label`, `items`), each item with `id`, `actor?`, `action`, `target?`, `href?`, `time`, `icon?`, `tone?` and `detail?`. |
| `onLoadMore` | `() => void` | — | Renders a Load more button at the bottom of the feed and runs when activated. |
| `loading` | `boolean` | `false` | Marks the feed or Load more button busy while keeping the button focusable. |
| `empty` | `ReactNode` | `'No activity yet'` | Content shown when all groups are empty and `loading` is false. |
| `plain` | `boolean` | `false` | Drops the frame and background for content that already sits on a panel. |

## Keyboard and accessibility

The feed exposes a keyboard-focusable scroll region (`role="region"` and `tabindex="0"`) named by a visually hidden heading, so Arrow and Page keys scroll tall histories even when no links are present. Day groups render as nested ordered lists with sticky `<h3>` headings linked to each group's list via `aria-labelledby`. Targets with `href` render as native links with a misty patch on focus. Optional `tone` colors only the node icon or mark while keeping entry text neutral. Activating Load more preserves the scroll offset and keeps focus on the button through `loading` (using `aria-busy` and `aria-disabled` instead of native `disabled`); if Load more disappears after the final page, focus moves without scrolling to the first newly appended entry.

## Motion

`ActivityFeed` stays still at rest. New entries prepended at the top resolve softly once from 4 px of blur and a short vertical offset over 200 ms without replaying existing entries or older items appended at the bottom. Pressing Load more softens its inner label while the target stays fixed, and the spinner runs only while `loading` is true. Reduced motion disables entry blur, travel, press scaling and spinning.

## Related

[Comment thread](/components/comment-thread) · [Notification list](/components/notification-list)
