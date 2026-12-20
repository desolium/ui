# Search field

Filter a list as you type and clear it with Escape.

## Usage

```tsx
import { useState } from 'react'
import { SearchField } from '@desolium/iris'

const assets = ['Ambient loop', 'Orbit', 'Timeline']
export function Example() {
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const results = assets.filter((item) => item.toLowerCase().includes(term))
  return (
    <div
      className="iris"
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 12 }}
    >
      <SearchField
        label="Search assets"
        placeholder="Search assets…"
        value={query}
        onValueChange={setQuery}
      />
      <div className="ir-row" role="status">
        <span className="ir-muted" style={{ fontSize: 13 }}>
          {results.join(' · ') || 'No matching assets'}
        </span>
        <span className="ir-value">
          {results.length}/{assets.length}
        </span>
      </div>
    </div>
  )
}
```

Filter small local lists immediately. For remote data, debounce the request and keep the query responsive. Announce result counts in a separate status region.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `value` | `string` | — | Controlled query. |
| `defaultValue` | `string` | `''` | Initial query when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Receives typed or cleared text. |
| `shortcut` | `string` | — | Key hint displayed while empty and unfocused. Your application registers the shortcut. |
| `size` | `'small' \| 'medium'` | `'medium'` | 40 px for forms or 32 px for toolbars. |
| `...props` | `InputHTMLAttributes` | — | Native input attributes including `placeholder`, `disabled`, `readOnly` and `ref`. |

## Keyboard and accessibility

Escape clears a nonempty editable field while ignoring active IME composition. Inside an Iris dialog or popover, the first Escape clears the query and a second Escape closes the panel. Activating the clear button empties the field and returns focus to the input, and clearing by button or Escape politely announces that the search was cleared. Keep `label` meaningful when the placeholder disappears.

## Motion

Focus strengthens the field border, adds a soft halo and turns the magnifier into place. Pressing the field briefly softens the magnifier while keeping the query sharp. Clearing a query with Escape or the clear button briefly pops the magnifier icon. The shortcut badge slides away on focus in the direction of text flow, and the clear icon resolves once when text first appears. Reduced motion skips the rotation, pop, badge slide and softening.

## Related

[Command menu](/components/command-menu) · [Text field](/components/text-field) · [Multi select](/components/multi-select)
