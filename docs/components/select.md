# Select

Choose one value from a compact list.

## Usage

```tsx
import { Archive, Layers, Monitor } from 'lucide-react'
import { Select } from '@desolium/iris'

const workspaces = [
  { value: 'studio', label: 'Studio', icon: <Layers size={16} /> },
  { value: 'desktop', label: 'Desktop', icon: <Monitor size={16} /> },
  { value: 'archive', label: 'Archive', icon: <Archive size={16} /> }
]
export function Example() {
  return <Select label="Workspace" defaultValue="studio" options={workspaces} />
}
```

Use unique, nonempty values. Give every option a meaningful text label even when it includes an icon. Use a segmented control when every choice should remain visible.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `options` | `readonly Choice[]` | Required | Each option has `value` and `label` strings, with optional `icon` and `disabled`. Keep values unique. |
| `value` | `string` | — | Controlled selection. |
| `defaultValue` | `string` | — | Initial selection in uncontrolled mode. |
| `onValueChange` | `(value: string) => void` | — | Receives the selected value. |
| `placeholder` | `string` | `'Select…'` | Shown until a value is selected. |
| `disabled` | `boolean` | `false` | Blocks interaction. |
| `name` | `string` | — | Name used when submitting a form. |
| `size` | `'small' \| 'medium'` | `'medium'` | 40 px for forms or 32 px for toolbars. |
| `fit` | `boolean` | `false` | Hugs the current value instead of filling the parent. |

## Keyboard and accessibility

Space, Enter, Up or Down arrows open the list. Navigate with arrows, Home, End or type-ahead, confirm with Enter or Space, and cancel with Escape to return focus to the trigger. The trigger exposes both `label` and the current selection to assistive technology, and the popup renders in a portal with scrollable overflow for long lists.

## Motion

The field keeps a defined border and a soft halo while focused or open. The trigger label softens briefly on press. The chevrons converge as the list opens, and the selected row draws a check. A changed value sharpens over 120 ms while dismissing the list leaves the existing label still. Reduced motion skips the entrance blur, chevron motion and check trace.

## Related

[Multi select](/components/multi-select) · [Combobox](/components/combobox) · [Segmented control](/components/segmented-control)
