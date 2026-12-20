# Toggle group

Combine independent formatting or view options in a compact toolbar.

## Usage

```tsx
import { Bold, Italic, Underline, Strikethrough } from 'lucide-react'
import { ToggleGroup } from '@desolium/iris'

export function Example() {
  return (
    <ToggleGroup
      label="Text style"
      defaultValue={['Bold']}
      options={[Bold, Italic, Underline, Strikethrough].map((Icon, i) => ({
        value: ['Bold', 'Italic', 'Underline', 'Strike'][i],
        label: ['Bold', 'Italic', 'Underline', 'Strike'][i],
        icon: <Icon size={17} />,
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the toggle group for assistive technology. |
| `value` | `string[]` | — | Controlled list of active option values. |
| `defaultValue` | `string[]` | [] | Initial uncontrolled list of active values. |
| `onValueChange` | `(value: string[]) => void` | — | Receives the updated list of active values after any toggle. |
| `options` | `readonly Choice[]` | Required | Items with `value`, `label`, and optional `icon` and `disabled`. |
| `disabled` | `boolean` | false | Disables every option in the group. |

## Keyboard and accessibility

Tab enters the group on the last focused or first enabled option. Left and Right arrows move focus across enabled options without changing their state, mirroring automatically in right-to-left layouts, and Home and End jump to the first and last enabled option. Space or Enter toggles the focused option independently and updates `aria-pressed`. Icon-only items use `label` as their accessible name and tooltip.

## Motion

Pressing an option softens and compresses its inner icon or text inside a fixed thirty-two-pixel target while neighboring options remain still. Active toggles lift onto the selected surface over `--iris-fast`. Reduced motion removes press scaling, blur and surface transitions.

## Related

[Radio group](/components/radio-group) · [Segmented control](/components/segmented-control) · [Number stepper](/components/number-stepper)
