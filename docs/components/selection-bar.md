# Selection bar

Act on selected items from a floating bar anchored to the bottom of its container.

## Usage

```tsx
import { useRef, useState } from 'react'
import { Check, Copy, Download, Trash2 } from 'lucide-react'
import { SelectionBar } from '@desolium/iris'

const files = [
  { id: 'hero', name: 'Hero-render.png', size: '4.2 MB' },
  { id: 'tokens', name: 'Palette-tokens.json', size: '18 KB' },
  { id: 'motion', name: 'Motion-spec.pdf', size: '1.1 MB' },
]

export function Example() {
  const [selected, setSelected] = useState<string[]>(['hero', 'tokens'])
  const [note, setNote] = useState('')
  const firstItem = useRef<HTMLButtonElement>(null)

  function toggle(id: string) {
    setNote('')
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  function run(verb: string) {
    const n = selected.length
    setNote(`${verb} ${n} ${n === 1 ? 'file' : 'files'}`)
    if (verb === 'Deleted') setSelected([])
  }

  return (
    <div
      className="iris"
      style={{
        position: 'relative',
        width: '100%',
        minHeight: 192,
        padding: '0 0 56px',
      }}
    >
      <div
        className="ir-row"
        style={{ height: 20, marginBottom: 6, paddingInline: 2, fontSize: 12 }}
      >
        <span className="ir-muted">Files</span>
        <span className="ir-muted" role="status">
          {note && (
            <span key={note} className="ir-change">
              {note}
            </span>
          )}
        </span>
      </div>
      <div role="group" aria-label="Project files" style={{ display: 'grid', gap: 4 }}>
        {files.map((file, index) => {
          const checked = selected.includes(file.id)
          return (
            <button
              key={file.id}
              ref={index === 0 ? firstItem : undefined}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => toggle(file.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                width: '100%',
                height: 36,
                padding: '0 10px',
                borderRadius: 'var(--iris-control)',
                border: '1px solid ' + (checked ? 'var(--iris-rim)' : 'var(--iris-line)'),
                background: checked ? 'var(--iris-raised)' : 'var(--iris-layer)',
                color: checked ? 'var(--iris-text)' : 'var(--iris-body)',
                textAlign: 'start',
                transition: 'background-color var(--iris-fast), border-color var(--iris-fast)',
              }}
            >
              <span
                aria-hidden
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  flex: 'none',
                  width: 18,
                  height: 18,
                  borderRadius: 5,
                  border: '1px solid ' + (checked ? 'transparent' : 'var(--iris-rim)'),
                  background: checked ? 'var(--iris-primary)' : 'transparent',
                  color: 'var(--iris-inverse)',
                }}
              >
                {checked && <Check size={12} strokeWidth={2.4} />}
              </span>
              <span className="ir-cut" style={{ flex: 1, fontSize: 13 }}>
                {file.name}
              </span>
              <span className="ir-value">{file.size}</span>
            </button>
          )
        })}
      </div>
      <SelectionBar
        label="File selection actions"
        count={selected.length}
        onClear={() => setSelected([])}
        returnFocus={firstItem}
        actions={[
          { label: 'Duplicate', icon: <Copy size={15} />, onSelect: () => run('Duplicated') },
          { label: 'Download', icon: <Download size={15} />, onSelect: () => run('Downloaded') },
          { label: 'Delete', icon: <Trash2 size={15} />, onSelect: () => run('Deleted'), danger: true },
        ]}
      />
    </div>
  )
}
```

Give the surrounding region `position: relative` and reserve space at the bottom so the bar does not obscure the last row. By default the bar uses `position: absolute` at the bottom edge of its nearest positioned parent. Pass `returnFocus` to specify where focus should land when clearing from inside the bar.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the toolbar. |
| `count` | `number` | Required | Number of selected items displayed with tabular numerals. |
| `actions` | `readonly SelectionBarAction[]` | Required | Commands with `label`, `onSelect`, optional `icon`, `danger` and `disabled`. Give `items` instead of `onSelect` to open a menu of choices. |
| `onClear` | `() => void` | Required | Clears the selection when activated or on Escape inside the bar. |
| `open` | `boolean` | `count > 0` | Controls whether the bar is shown. |
| `noun` | `string` | selected | Label shown next to the count and announced with updates. |
| `returnFocus` | `RefObject<HTMLElement \| null>` | — | Target element focused when clearing from inside the bar. |

## Keyboard and accessibility

Focus never moves into the bar when it appears. Tab reaches the actions and clear button; Left, Right, Home and End move among enabled buttons inside the bar. Overflow actions scroll horizontally inside the bar on narrow screens while keeping the count and clear button pinned. Icon actions expose their `label` as an accessible name and in a tooltip on hover or focus. Pressing Escape inside the bar clears the selection. When clearing from inside the bar (including from a nested action menu), focus moves to `returnFocus`, falling back to the previously focused control or the first focusable control in the container so focus never falls to the document body. Count updates are announced politely through a persistent live region.

## Motion

The bar rises 10 px and resolves 6 px of blur over 220 ms when appearing, then fades out over 120 ms when dismissed while holding the previous count steady. The count badge keeps a fixed minimum width with tabular numerals so actions never shift. Reduced motion removes travel, blur and fading.

## Related

[Toolbar](/components/toolbar) · [Data table](/components/data-table)
