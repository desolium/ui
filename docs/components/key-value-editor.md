# Key value editor

Edit structured key-value pairs for environment variables, HTTP headers or request metadata.

## Usage

```tsx
import { useState } from 'react'
import { KeyValueEditor, type KeyValueEntry } from '@desolium/iris'

const initialPairs: KeyValueEntry[] = [
  { id: 'env-1', key: 'NODE_ENV', value: 'production', enabled: true },
  { id: 'env-2', key: 'API_BASE_URL', value: 'https://api.iris.dev', enabled: true },
  { id: 'env-3', key: 'WEBHOOK_SECRET', value: 'whsec_98f21b4d90c3a7e1', secret: true, enabled: true },
  { id: 'env-4', key: 'DEBUG_SQL', value: 'true', enabled: false },
]

export function Example() {
  const [pairs, setPairs] = useState<KeyValueEntry[]>(initialPairs)

  return (
    <KeyValueEditor
      label="Environment variables"
      value={pairs}
      onValueChange={setPairs}
      keyPlaceholder="VARIABLE"
      valuePlaceholder="Value"
      addLabel="Add variable"
      toggleable
      hint="Paste multi-line KEY=VALUE text into any row to split it automatically."
    />
  )
}
```

Enable `maskSecrets` when every value should default to masked password fields, or set `secret: true` on individual entries for mixed lists. Pasting `.env` lines (`export KEY="value"`) or header lines (`Header-Name: value`) splits automatically into rows.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Persistent title and accessible group name for the editor. |
| `value` | `KeyValueEntry[]` | — | Controlled list of `{ id, key, value, secret?, enabled? }` rows. |
| `defaultValue` | `KeyValueEntry[]` | `[]` | Initial rows when uncontrolled. |
| `onValueChange` | `(value: KeyValueEntry[]) => void` | — | Called whenever rows are added, edited, toggled, pasted or removed. |
| `keyLabel` | `string` | `'Key'` | Column heading and accessible prefix for key inputs. |
| `valueLabel` | `string` | `'Value'` | Column heading and accessible prefix for value inputs. |
| `keyPlaceholder` | `string` | `'KEY_NAME'` | Placeholder shown inside empty key fields. |
| `valuePlaceholder` | `string` | `'Value'` | Placeholder shown inside empty value fields. |
| `addLabel` | `string` | `'Add pair'` | Label for the button that appends a blank row. |
| `maskSecrets` | `boolean` | `false` | Masks all rows by default (unless an entry sets `secret: false`) with a per-row reveal toggle. |
| `toggleable` | `boolean` | `false` | Renders a per-row checkbox to enable or disable individual entries without deleting them. |
| `caseInsensitiveKeys` | `boolean` | `false` | Treats keys differing only in case as duplicates (useful for HTTP headers). |
| `maxRows` | `number` | — | Caps the total number of rows, disabling addition and truncating excess pasted lines. |
| `hint` | `string` | — | Supporting text rendered below the editor. |
| `error` | `string` | — | Replaces the hint, switches the outer surface to a dashed border and refuses once when set. |
| `disabled` | `boolean` | `false` | Dims the editor and blocks all edits, toggles and row buttons. |
| `readOnly` | `boolean` | `false` | Keeps values readable, selectable and revealable while hiding add and remove controls. |
| `className` | `string` | — | Additional class name on the outer wrapper. |

## Keyboard and accessibility

Tab moves linearly through each row's optional enable checkbox, key input, value input, optional reveal toggle and remove button, then reaches the add button in the footer. Every input carries an explicit accessible name tied to its row or key, and secret reveal buttons expose `aria-pressed`. Duplicate keys among enabled rows mark the affected key inputs with `aria-invalid`, a dashed contour, an inline warning icon and a shared duplicate count badge. Adding a row moves focus immediately to the new row's key input; removing a row moves focus to the next row's remove button, the previous row's remove button when removing the final row, or the add button when the list becomes empty. Pasting, adding, removing and toggling secret visibility announce concise updates in a polite live region.

## Motion

Each 32 px input lights its own single-edge contour and soft halo on focus while keeping monospace characters sharp. Icon buttons, row toggles and the add button compress softly on press through `pressFeedback`, and secret reveal icons swap smoothly in place. Pasting multiple `KEY=VALUE` lines gathers a quiet glow over the row surface, while hitting `maxRows` or entering an `error` state triggers a single horizontal refusal. Reduced motion skips glow, refusal, press compression and icon entrance while preserving focus edges, duplicate indicators and announcements.

## Related

[Property list](/components/property-list) · [Password field](/components/password-field) · [Settings list](/components/settings-list)
