# Toolbar

Group related commands into one keyboard navigation stop.

## Usage

```tsx
import { useState } from 'react'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight } from 'lucide-react'
import { Toolbar } from '@desolium/iris'

export function Example() {
  const [active, set] = useState(0)
  return (
    <Toolbar
      label="Paragraph alignment"
      items={[AlignLeft, AlignCenter, AlignRight, AlignJustify].map((Icon, i) => ({
        label: ['Left', 'Center', 'Right', 'Justify'][i],
        icon: <Icon size={17} />,
        pressed: i === active,
        onSelect: () => set(i),
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the toolbar. |
| `items` | `readonly (Action & { pressed?: boolean })[]` | Required | Commands with `label`, `onSelect`, optional `icon`, `shortcut`, `disabled`, `danger`, `divided` and `pressed` state. |

## Keyboard and accessibility

Tab reaches the toolbar as one stop using roving focus. Left and Right arrows loop across enabled commands (following reading order in right-to-left layouts), and Home and End jump to the first and last command. Enter or Space activates the focused command. Icon buttons expose their `label` via `aria-label` and `title`, and toggle commands expose `aria-pressed`.

## Motion

Hover, focus and pressed surfaces transition over 120 ms. Activating a command softens and compresses its inner icon or text while the button target and focus edge remain fixed. Reduced motion disables transitions and press scaling.

## Related

[Menubar](/components/menubar) · [Dock](/components/dock)
