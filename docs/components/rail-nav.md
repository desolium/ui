# Rail nav

Switch top-level destinations from a slim icon rail with badges, keyboard shortcuts and tooltips.

## Usage

```tsx
import { useState } from 'react'
import { Bell, Compass, GitBranch, Inbox, Layers, Settings } from 'lucide-react'
import { RailNav } from '@desolium/iris'

const views = {
  inbox: { title: 'Inbox', detail: '4 unread review requests waiting for feedback.' },
  explore: { title: 'Explore', detail: 'Browse shared kits, tokens and release templates.' },
  branches: { title: 'Branches', detail: '2 active feature branches synced with origin.' },
  layers: { title: 'Layers', detail: 'Inspect surface hierarchy and component composition.' },
  alerts: { title: 'Alerts', detail: '2 deployment notifications from the latest run.' },
  settings: { title: 'Settings', detail: 'Workspace appearance, motion and access controls.' },
} as const

type View = keyof typeof views

export function Example() {
  const [view, setView] = useState<View>('inbox')
  const current = views[view]

  return (
    <div
      className="iris"
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'stretch',
        width: '100%',
        minHeight: 324,
      }}
    >
      <RailNav
        label="Primary navigation"
        value={view}
        onValueChange={(next) => setView(next as View)}
        header={
          <span
            aria-hidden="true"
            style={{
              width: 24,
              height: 24,
              borderRadius: 7,
              display: 'grid',
              placeItems: 'center',
              background: 'var(--iris-primary)',
              color: 'var(--iris-inverse)',
              font: '600 11px/1 var(--iris-mono)',
            }}
          >
            Ir
          </span>
        }
        items={[
          { value: 'inbox', label: 'Inbox', icon: <Inbox size={17} />, badge: 4, shortcut: 'G I' },
          { value: 'explore', label: 'Explore', icon: <Compass size={17} />, shortcut: 'G E' },
          { value: 'branches', label: 'Branches', icon: <GitBranch size={17} />, shortcut: 'G B' },
          { value: 'layers', label: 'Layers', icon: <Layers size={17} />, shortcut: 'G L' },
        ]}
        footerItems={[
          { value: 'alerts', label: 'Alerts', icon: <Bell size={17} />, badge: 2 },
          { value: 'settings', label: 'Settings', icon: <Settings size={17} />, shortcut: '⌘ ,' },
        ]}
      />
      <div
        style={{
          flex: 1,
          minWidth: 0,
          padding: 16,
          borderRadius: 'var(--iris-surface)',
          border: '1px solid var(--iris-edge)',
          background: 'var(--iris-panel)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <strong style={{ fontSize: 15, fontWeight: 550, color: 'var(--iris-text)' }}>
          {current.title}
        </strong>
        <p style={{ margin: 0, fontSize: 13, lineHeight: '19px', color: 'var(--iris-muted)' }}>
          {current.detail}
        </p>
      </div>
    </div>
  )
}
```

Pass `orientation="horizontal"` to turn the rail into a compact top or bottom bar. Set `href` on an item for a semantic link, or `onSelect` to run a utility action without replacing the active destination.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the `<nav>` landmark. |
| `items` | `readonly RailNavItem[]` | Required | Primary destinations with `value`, `label`, `icon` and optional `shortcut`, `badge`, `href`, `onSelect` and `disabled`. |
| `footerItems` | `readonly RailNavItem[]` | `[]` | Utility items anchored to the bottom (vertical) or trailing end (horizontal). |
| `orientation` | `'vertical' \| 'horizontal'` | vertical | Axis along which items and the active indicator align. |
| `header` | `ReactNode` | — | Optional compact slot at the start of the rail, such as a brand mark. |
| `tooltipDelay` | `number` | `200` | Hover delay in milliseconds before item tooltips open. |
| `value` | `string` | — | Controlled active destination value. |
| `defaultValue` | `string` | First enabled item | Initial active destination when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when an enabled destination without `onSelect` is chosen. |

## Keyboard and accessibility

Renders a named `<nav>` landmark using roving focus so Tab reaches the rail as a single stop. In vertical mode, Up and Down arrows move across enabled primary and footer items (wrapping at the ends); in horizontal mode, Left and Right move in reading order, including right-to-left layouts. Home and End jump to the first and last enabled items. Every item announces its label and numeric badge count via `aria-label`, marks the current destination with `aria-current="page"`, and opens a tooltip showing the label, count and optional shortcut on hover or keyboard focus.

## Motion

The active indicator pill glides along the rail edge over 200 ms and softly blurs while traveling, snapping directly into place without blur when the rail resizes or changes orientation. Pressing an item compresses and softens its icon inside a fixed 36 px target. Tooltips resolve from 6 px of blur over 120 ms on the opposite side of the rail. Reduced motion snaps the pill immediately and disables blur and press scaling.

## Related

[Sidebar](/components/sidebar) · [Dock](/components/dock) · [Tabs](/components/tabs)
