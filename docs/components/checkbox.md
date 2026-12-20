# Checkbox

Choose several items or mark a group as partly selected.

## Usage

```tsx
import { useState } from 'react'
import { Checkbox } from '@desolium/iris'

export function Example() {
  const [state, set] = useState([true, false])
  const count = state.filter(Boolean).length
  return (
    <div
      className="iris"
      style={{ display: 'grid', gap: 6, width: 'fit-content', marginInline: 'auto' }}
      role="group"
      aria-label="Export contents"
    >
      <div className="ir-row">
        <Checkbox
          checked={count === state.length || (count > 0 && 'indeterminate')}
          label="Select all"
          onCheckedChange={(v) => set(state.map(() => v))}
        />
        <span className="ir-value">
          {count}/{state.length}
        </span>
      </div>
      <div style={{ display: 'grid', gap: 6, marginInlineStart: 24 }}>
        {['Source files', 'Build artifacts'].map((label, i) => (
          <Checkbox
            label={label}
            key={label}
            checked={state[i]}
            onCheckedChange={(v) => set(state.map((p, n) => (n === i ? v : p)))}
          />
        ))}
      </div>
    </div>
  )
}
```

Use one checkbox per option. A parent can derive its mixed state from its children. Use a switch for a preference with immediate effect.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `checked` | `boolean \| "indeterminate"` | — | Controlled selection, including a partially selected group. |
| `defaultChecked` | `boolean \| "indeterminate"` | false | Initial state in uncontrolled mode. |
| `onCheckedChange` | `(checked: boolean) => void` | — | Receives the next state. |
| `disabled` | `boolean` | false | Blocks interaction. |
| `name` | `string` | — | Name used when submitting a form. |

## Keyboard and accessibility

Space toggles the box (`role="checkbox"`). The visible label is explicitly associated with the control so clicking the text toggles the box as well. Use a `role="group"` or fieldset with a label for related choices. An indeterminate box displays a dash and exposes `aria-checked="mixed"`.

## Motion

Pressing softens the square and its mark while the label stays fixed. The check or dash draws over 120 ms and retracts when cleared, and the box gives a brief settling pop as a user check lands. Changing direction interrupts the stroke. Reduced motion shows the selected mark immediately without scaling.

## Related

[Switch](/components/switch) · [File upload](/components/file-upload)
