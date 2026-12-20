# Text field

Enter a short value with a label, hint and error message.

## Usage

```tsx
import { useState } from 'react'
import { Folder } from 'lucide-react'
import { TextField } from '@desolium/iris'

export function Example() {
  const [name, setName] = useState('Orbit')
  const limit = 32
  return (
    <TextField
      label="Project name"
      prefix={<Folder size={16} aria-hidden />}
      value={name}
      placeholder="Name your project"
      onChange={(e) => setName(e.target.value)}
      maxLength={limit}
      suffix={
        <span
          className="ir-value"
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <circle cx="8" cy="8" r="6" stroke="var(--iris-rim)" />
            <circle
              cx="8"
              cy="8"
              r="6"
              pathLength={limit}
              stroke="currentColor"
              transform="rotate(-90 8 8)"
              strokeDasharray={name.length + ' ' + limit}
            />
          </svg>
          {name.length}/{limit}
        </span>
      }
      hint="Spaces count toward the limit."
      error={!name.trim() ? 'Enter a project name.' : undefined}
    />
  )
}
```

Keep instructions in a hint. Use the placeholder for an example and the error for a specific correction. Validate when the user has had a chance to finish.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `hint` | `string` | — | Supporting text below the field. |
| `error` | `string` | — | Replaces the hint, switches the border to dashed and sets `aria-invalid`. |
| `prefix` | `ReactNode` | — | Leading icon or static adornment inside the field. |
| `suffix` | `ReactNode` | — | Trailing meter, unit or action inside the field. |
| `...props` | `InputHTMLAttributes` | — | Native input properties including `value`, `onChange`, `name`, `id`, `disabled` and `ref`. |

## Keyboard and accessibility

Clicking the label, the field padding or any static adornment focuses the input without stealing clicks from interactive buttons inside `prefix` or `suffix`. A generated ID connects the hint or error via `aria-describedby`, and the note updates politely as validation changes. When `maxLength` is set, `.ir-input` exposes `data-limit` while the value is at the limit, and trying to type or paste past the limit politely announces the character limit once per collision until the value shortens or loses focus. Pass an explicit `id` to coordinate a form.

## Motion

Focus brightens the existing border and adds a soft halo. Pressing the field briefly softens the leading icon and an inner contour while leaving the text, caret, focus border and character meter sharp. The meter updates immediately, including on paste and deletion. Attempting to type or paste past `maxLength` gives the field a short sideways shiver while mist gathers around it and the non-interactive `suffix` pops and gains contrast at the limit, and a newly appearing `error` refuses once. Reduced motion skips the shiver, mist pulse, pop, press softening and icon entrance while keeping the higher-contrast suffix, thicker mist and limit announcement.

## Related

[Search field](/components/search-field) · [Inline edit](/components/inline-edit) · [Select](/components/select)
