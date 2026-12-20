# Sidebar

Move between the sections of an app from a navigation panel that folds into an icon rail.

## Usage

```tsx
import { useState } from 'react'
import { Inbox, ListChecks, Settings, Tag, Users } from 'lucide-react'
import { Sidebar } from '@desolium/iris'

const pages = {
  inbox: { title: 'Inbox', detail: '4 unread updates from reviewers.' },
  tasks: { title: 'Tasks', detail: '12 open items in the current cycle.' },
  releases: { title: 'Releases', detail: 'v2.4 staged for verification.' },
  team: { title: 'Team', detail: '8 members across design and engineering.' },
  settings: { title: 'Settings', detail: 'Notifications, access and billing.' },
} as const

type Page = keyof typeof pages

export function Example() {
  const [page, setPage] = useState<Page>('inbox')
  const current = pages[page]

  return (
    <div
      className="iris"
      style={{
        display: 'flex',
        width: '100%',
        height: 228,
        border: '1px solid var(--iris-edge)',
        borderRadius: 'var(--iris-surface)',
        overflow: 'hidden',
        background: 'var(--iris-bg)',
      }}
    >
      <Sidebar
        label="Workspace"
        value={page}
        onValueChange={(next) => setPage(next as Page)}
        header={
          <span style={{ fontSize: 13, fontWeight: 560, color: 'var(--iris-text)' }}>
            Workspace
          </span>
        }
        sections={[
          {
            items: [
              { value: 'inbox', label: 'Inbox', icon: <Inbox size={15} />, count: 4 },
              { value: 'tasks', label: 'Tasks', icon: <ListChecks size={15} />, count: 12 },
              { value: 'releases', label: 'Releases', icon: <Tag size={15} /> },
            ],
          },
          {
            items: [
              { value: 'team', label: 'Team', icon: <Users size={15} /> },
              { value: 'settings', label: 'Settings', icon: <Settings size={15} /> },
            ],
          },
        ]}
      />
      <div
        style={{
          flex: 1,
          minWidth: 0,
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <strong style={{ fontSize: 13, fontWeight: 550, color: 'var(--iris-text)' }}>
          {current.title}
        </strong>
        <p style={{ margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--iris-muted)' }}>
          {current.detail}
        </p>
      </div>
    </div>
  )
}
```

Pass `href` on an item to render an anchor link instead of a button, and add `label` to a section to group items under a heading. Use `collapsed`, `defaultCollapsed` and `onCollapsedChange` to persist the rail state.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the navigation landmark and fold button. |
| `sections` | `readonly SidebarSection[]` | Required | Groups of `{ label?, items }` where each item accepts `value`, `label`, optional `icon`, `count`, `shortcut`, `disabled`, `href` and `onSelect`. `onSelect` runs an action and leaves the current page selected. |
| `value` | `string` | — | Controlled active item value. |
| `defaultValue` | `string` | First enabled item | Initial active item when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when an enabled item is selected. |
| `collapsed` | `boolean` | — | Controlled collapsed rail state. |
| `defaultCollapsed` | `boolean` | `false` | Initial collapsed state when uncontrolled. |
| `onCollapsedChange` | `(collapsed: boolean) => void` | — | Called when the fold button toggles the rail. |
| `header` | `ReactNode` | — | Content shown beside the fold button when expanded. |
| `footer` | `ReactNode` | — | Content shown at the bottom of the panel when expanded. |
| `collapsedFooter` | `ReactNode` | — | Replaces the footer in the folded rail. Without it the footer hides. |

## Keyboard and accessibility

Renders a named `<nav>` landmark with semantic links when `href` is set and native buttons otherwise. The active destination carries `aria-current="page"`. Up and Down arrows move focus across enabled items in all sections (wrapping at the ends), and Home and End jump to the first and last enabled items. Every item announces its label and numeric count in both expanded and collapsed states; when folded into the icon rail, hovering or focusing an item shows a tooltip with its label and count, while collapsed header and footer regions become inert so focus never lands on hidden controls. The fold button exposes `aria-expanded` and `aria-controls`.

## Motion

Toggling the fold button transitions the panel width smoothly over 200 ms while every icon remains anchored at the same horizontal and vertical coordinates. When collapsing, labels and tabular counts fade cleanly and nonzero counts settle into a small dot on the icon corner. When expanding, labels, section headings, counts, header and footer resolve softly from 4 px of blur over 120 ms, leaving no filter at rest. Pressing any item or the fold button softens its inner icon and label inside a fixed target. All transitions and animations disable cleanly under `data-motion="reduced"` and `prefers-reduced-motion`.

## Related

[Split view](/components/split-view) · [Workspace switcher](/components/workspace-switcher) · [Table of contents](/components/table-of-contents)
