# Path bar

Navigate a hierarchical path with sibling switchers, inline raw path editing and one-click copy.

## Usage

```tsx
import { useState } from 'react'
import { FileCode, Folder } from 'lucide-react'
import { PathBar, type PathBarSegment, type PathBarSibling } from '@desolium/iris'

const directorySiblings: Record<string, readonly PathBarSibling[]> = {
  src: [
    { id: 'src', label: 'src', icon: <Folder size={14} /> },
    { id: 'docs', label: 'docs', icon: <Folder size={14} /> },
    { id: 'scripts', label: 'scripts', icon: <Folder size={14} /> },
  ],
  kit: [
    { id: 'kit', label: 'kit', icon: <Folder size={14} /> },
    { id: 'site', label: 'site', icon: <Folder size={14} /> },
  ],
  'path-bar.tsx': [
    { id: 'path-bar.tsx', label: 'path-bar.tsx', icon: <FileCode size={14} /> },
    { id: 'tab-bar.tsx', label: 'tab-bar.tsx', icon: <FileCode size={14} /> },
    { id: 'sheet.tsx', label: 'sheet.tsx', icon: <FileCode size={14} /> },
  ],
}

function buildSegments(parts: readonly string[]): PathBarSegment[] {
  return parts.map((part, index) => {
    const isFile = index === parts.length - 1 && part.includes('.')
    const siblings = directorySiblings[part]
    return {
      id: `${index}-${part}`,
      label: part,
      icon: isFile ? <FileCode size={13} /> : <Folder size={13} />,
      siblings,
    }
  })
}

export function Example() {
  const [parts, setParts] = useState<string[]>(['iris', 'src', 'kit', 'path-bar.tsx'])
  const [note, setNote] = useState('')

  return (
    <div className="iris ir-stack" style={{ gap: 8 }}>
      <PathBar
        label="File path"
        segments={buildSegments(parts)}
        editable
        copyable
        onSelect={(segment, index) => {
          setParts((prev) => prev.slice(0, index + 1))
          setNote(`Opened ${segment.label}`)
        }}
        onSelectSibling={(sibling, _segment, index) => {
          setParts((prev) => prev.map((entry, i) => (i === index ? sibling.label : entry)))
          setNote(`Switched to ${sibling.label}`)
        }}
        onPathSubmit={(raw) => {
          const next = raw
            .split('/')
            .map((part) => part.trim())
            .filter(Boolean)
          if (next.length > 0) {
            setParts(next)
            setNote(`Navigated to ${next.join('/')}`)
          }
        }}
        onCopy={(path) => setNote(`Copied ${path}`)}
      />
      <div className="ir-row" style={{ minHeight: 18, paddingInline: 2 }}>
        <span className="ir-muted" style={{ fontSize: 12 }}>
          Click empty space or press F2 to edit raw path.
        </span>
        <span className="ir-value" role="status">
          {note && (
            <span key={note} className="ir-change">
              {note}
            </span>
          )}
        </span>
      </div>
    </div>
  )
}
```

Use `PathBar` inside file browsers, editors and deep workspace views where users switch sibling folders, jump to ancestors or paste a raw path directly. For simple page-hierarchy links, use [Breadcrumbs](/components/breadcrumbs).

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `segments` | `readonly PathBarSegment[]` | Required | Ordered `{ id, label, icon?, siblings?, disabled? }` segments from root to the current location. |
| `label` | `string` | Path | Accessible name for the navigation landmark and inline path input. |
| `onSelect` | `(segment: PathBarSegment, index: number) => void` | — | Called when a segment button is activated. |
| `onSelectSibling` | `(sibling: PathBarSibling, segment: PathBarSegment, index: number) => void` | — | Called when an item is chosen from a segment's sibling menu. |
| `editable` | `boolean` | `false` | Allows switching to raw path text editing via the edit button, F2 or clicking empty track space. |
| `separator` | `string` | `/` | Delimiter used when formatting `segments` into the raw path string. |
| `rawPath` | `string` | Joined labels | Explicit raw path string used when editing and copying. |
| `onPathSubmit` | `(path: string) => void` | — | Called with the trimmed path when Enter or the confirm button submits an edit. |
| `copyable` | `boolean` | `false` | Renders a button that copies the raw path to the clipboard. |
| `onCopy` | `(path: string) => void` | — | Called after the path is copied. |
| `placeholder` | `string` | Enter path… | Placeholder text shown in the raw path input when empty. |
| `size` | `'small' \| 'medium'` | small | Matches the 32 px toolbar control or 40 px form control height. |
| `disabled` | `boolean` | `false` | Disables all segments, sibling menus, editing and copy actions. |

## Keyboard and accessibility

Renders a named `<nav>` landmark containing an ordered list of segment buttons, marking the final segment with `aria-current="location"`. Left and Right arrows move across enabled segments and sibling menu triggers in reading order (including right-to-left layouts), while Home and End jump to the ends. Pressing Down on a segment with `siblings` opens its dropdown menu. Pressing F2 enters inline raw path editing when `editable` is set; Enter submits, Escape cancels and restores focus to the edit button, and submitting an empty path refuses with a polite live announcement.

## Motion

Long paths scroll smoothly to keep the active leaf segment visible and soften overflowing edges with fade masks. Sibling chevrons rotate 180 degrees over 200 ms with a light spring when open, and the copy icon swaps to a check with a subtle pop on success. Submitting an empty path shivers the bar once for 280 ms without blurring text. Reduced motion snaps scroll updates and disables animations and press blur.

## Related

[Breadcrumbs](/components/breadcrumbs) · [Tree view](/components/tree-view) · [Dropdown menu](/components/dropdown-menu)
