# Radio group

Choose a single option from a vertical list of mutually exclusive items.

## Usage

```tsx
import { RadioGroup } from '@desolium/iris'

export function Example() {
  return (
    <RadioGroup
      label="Delivery"
      options={[
        { value: 'email', label: 'Email', description: 'Send a daily digest' },
        { value: 'push', label: 'Push', description: 'Notify immediately' },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the radio group for assistive technology. |
| `value` | `string` | — | Controlled selection. |
| `defaultValue` | `string` | first enabled | Initial uncontrolled value. |
| `onValueChange` | `(value: string) => void` | — | Receives the next value when the selection changes. |
| `options` | `readonly (Choice & { description?: string })[]` | Required | Items with `value`, `label`, and optional `description`, `icon` and `disabled`. |
| `name` | `string` | — | Form field name. |
| `disabled` | `boolean` | false | Disables every option in the group. |

## Keyboard and accessibility

Tab moves focus to the checked option, or the first enabled option when none is checked. Arrow keys move focus across enabled options and update the selection immediately, mirroring Left and Right in right-to-left layouts and skipping disabled items; Home and End select the first and last enabled options. Space checks the focused option. Each radio item binds its label through `aria-labelledby` and links its optional description through `aria-describedby`. Keyboard focus brightens the option's edge with a soft misty halo, switching to a system outline in forced-colors mode.

## Motion

Pressing an option softens and slightly compresses the radio indicator inside a fixed hit target. Selecting an option scales the inner dot into place with `--iris-rebound` while raising surface and border contrast. Reduced motion skips scaling, blur and transitions while preserving every state change.

## Related

[Choice cards](/components/choice-cards) · [Toggle group](/components/toggle-group) · [Number stepper](/components/number-stepper)
