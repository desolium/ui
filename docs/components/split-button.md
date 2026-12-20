# Split button

Pair a primary command with related alternatives.

## Usage

```tsx
import { useState } from 'react'
import { Check, Copy, FileDown, Save } from 'lucide-react'
import { SplitButton } from '@desolium/iris'

export function Example() {
  const [status, setStatus] = useState('')
  return (
    <div
      className="iris"
      style={{ display: 'grid', justifyItems: 'center', gap: 8, paddingTop: 28 }}
    >
      <SplitButton
        action={{
          label: 'Save',
          icon: <Save size={15} />,
          onSelect: () => setStatus('Saved changes'),
        }}
        items={[
          { label: 'Save copy', icon: <Copy size={15} />, onSelect: () => setStatus('Saved copy') },
          { label: 'Save draft', icon: <FileDown size={15} />, onSelect: () => setStatus('Saved draft') },
        ]}
      />
      <div
        className="ir-muted"
        role="status"
        style={{ display: 'flex', minHeight: 20, fontSize: 13 }}
      >
        {status && (
          <span key={status} className="ir-change">
            <Check size={14} />
            {status}
          </span>
        )}
      </div>
    </div>
  )
}
```

Use the left button for the default outcome and place secondary variants in the menu. Keep the primary label concise; long labels truncate cleanly on narrow screens without pushing the menu button off-row.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `action` | `Action` | Required | Primary button `label`, `onSelect` callback and optional `icon` and `disabled`. |
| `items` | `readonly Action[]` | Required | Alternative commands with unique `label` and `onSelect` callback. |
| `menuLabel` | `string` | More actions | Accessible name for the menu trigger and dropdown. |
| `variant` | `'primary' \| 'secondary'` | primary | Visual emphasis applied to both halves. |
| `disabled` | `boolean` | false | Disables both the primary command and the menu trigger. |

## Keyboard and accessibility

Both buttons sit in a labeled `role="group"` and remain separate Tab stops. Enter or Space on the primary half runs `action.onSelect`; Enter, Space or Down Arrow on the menu trigger opens the dropdown. Inside the menu, Up, Down, Home, End and type-ahead navigate enabled items, and Escape closes the menu and returns focus to the menu trigger.

## Motion

Each half compresses and softens its own face and contents independently on press without moving the sibling button. Opening the menu rotates the chevron 180 degrees over 200 ms while the dropdown expands and sharpens from 6 px of blur over 220 ms. Reduced motion removes rotation, travel and blur.

## Related

[Dropdown menu](/components/dropdown-menu) · [Button](/components/button)
