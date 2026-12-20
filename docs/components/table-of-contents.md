# Table of contents

Follow the current section while a document scrolls.

## Usage

```tsx
import { useRef } from 'react'
import { TableOfContents } from '@desolium/iris'

const sections = [
  {
    id: 'toc-surfaces',
    label: 'Surfaces',
    body: 'Near-black panels and hairline borders separate controls without extra shadows.',
  },
  {
    id: 'toc-borders',
    label: 'Borders',
    depth: 1,
    body: 'Use a single quiet edge at rest and raise contrast on hover or focus.',
  },
  {
    id: 'toc-spacing',
    label: 'Spacing',
    body: 'Keep horizontal and vertical gaps equal on the four-pixel grid.',
  },
  {
    id: 'toc-motion',
    label: 'Motion',
    body: 'Hold dense layouts still until someone interacts, then resolve the changed layer.',
  },
]

const tocItems = sections.map(({ id, label, depth }) => ({ id, label, depth }))

export function Example() {
  const doc = useRef<HTMLDivElement>(null)
  return (
    <div
      className="iris"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(88px, 100px) minmax(0, 1fr)',
        gap: 12,
        alignItems: 'start',
        height: 160,
      }}
    >
      <TableOfContents label="Guide sections" container={doc} offset={12} items={tocItems} />
      <div
        ref={doc}
        tabIndex={0}
        role="region"
        aria-label="Guide preview"
        style={{
          height: 160,
          overflowY: 'auto',
          padding: 12,
          borderRadius: 'var(--iris-control)',
          border: '1px solid var(--iris-edge)',
          background: 'var(--iris-layer)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {sections.map((section) => (
          <section key={section.id} id={section.id} aria-label={section.label} style={{ flex: 'none' }}>
            <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 540, color: 'var(--iris-text)' }}>
              {section.label}
            </p>
            <p style={{ margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--iris-muted)' }}>
              {section.body}
            </p>
          </section>
        ))}
      </div>
    </div>
  )
}
```

Pass a `container` ref to track a scrollable pane without moving the page or changing the URL. Omit `container` to track sections against the browser window.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the navigation landmark. |
| `items` | `readonly TocItem[]` | Required | Ordered `{ id, label, depth? }` entries matching section IDs in the document. |
| `container` | `RefObject<HTMLElement \| null>` | — | Scrollable element to observe and scroll. Defaults to the window. |
| `offset` | `number` | 0 | Pixel offset from the top of the scroll viewport used to align and detect sections. |
| `activeId` | `string` | — | Controlled active section ID. |
| `onActiveChange` | `(id: string) => void` | — | Receives the active section ID when scrolling or selecting a link. |

## Keyboard and accessibility

Renders a named navigation landmark containing an ordered list of anchor links. Tab moves through the links in document order and Enter scrolls to the chosen section. The active link carries `aria-current="location"`. When pairing the component with a custom scrolling container, make that container focusable (`tabIndex={0}`) with a region label so keyboard users can scroll it directly.

## Motion

A vertical marker along the rail slides smoothly over 200 ms to the active link and softens briefly while traveling. Clicking a link updates the active item at once and locks scroll tracking until the scroll settles so the marker never flickers through sections in between. Reduced motion (`data-motion="reduced"` or the system preference) snaps the marker and jumps the scroll position in one frame.

## Related

[Tree view](/components/tree-view) · [Tabs](/components/tabs)
