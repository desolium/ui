# Switch

Turn a setting on or off immediately.

## Usage

```tsx
import { Bell, Cloud } from 'lucide-react'
import { Switch } from '@desolium/iris'

export function Example() {
  return (
    <div
      className="iris ir-group"
      role="group"
      aria-label="Project settings"
      style={{ maxWidth: 312, marginInline: 'auto' }}
    >
      <Switch icon={<Cloud size={18} />} label="Cloud sync" defaultChecked />
      <Switch icon={<Bell size={18} />} label="Build alerts" />
    </div>
  )
}
```

Describe each setting with a stable label. Here `ir-group` aligns two settings with icons from `lucide-react`. If saving can fail, control `checked` and restore the prior value on failure.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `icon` | `ReactNode` | — | Decorative icon before the visible label. |
| `checked` | `boolean` | — | Controlled state. |
| `defaultChecked` | `boolean` | false | Initial state in uncontrolled mode. |
| `onCheckedChange` | `(checked: boolean) => void` | — | Receives the next state. |
| `disabled` | `boolean` | false | Blocks interaction. |
| `name` | `string` | — | Name used when submitting a form. |

## Keyboard and accessibility

Space or Enter toggles the switch (`role="switch"` with `aria-checked`). The visible label is explicitly associated with the button, so clicking anywhere on the row toggles the setting. Disabled switches stay out of interaction while keeping their current state legible.

## Motion

The thumb widens 3 px toward the center of the track and briefly softens on press. It travels 16 px as it returns to a circle, gathering a faint monochrome light on the side where it lands before clearing. Another toggle reverses the movement immediately. Reduced motion switches the thumb and track to their new state in one frame without the landing glow.

## Related

[Checkbox](/components/checkbox) · [Popover](/components/popover)
