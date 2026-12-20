# Choice cards

Pick one option from cards that pair a title with an icon, description and trailing detail.

## Usage

```tsx
import { Film, Sparkles, Zap } from 'lucide-react'
import { ChoiceCards } from '@desolium/iris'

export function Example() {
  return (
    <ChoiceCards
      label="Export quality"
      defaultValue="standard"
      options={[
        {
          value: 'draft',
          label: 'Draft',
          description: '720p preview for review',
          detail: '14 MB',
          icon: <Zap size={16} />,
        },
        {
          value: 'standard',
          label: 'Standard',
          description: '1080p MP4 for web',
          detail: '48 MB',
          icon: <Film size={16} />,
        },
        {
          value: 'master',
          label: 'Master',
          description: '4K ProRes archive',
          detail: '310 MB',
          icon: <Sparkles size={16} />,
        },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the radio group for assistive technology. |
| `options` | `readonly ChoiceCardOption[]` | Required | Cards with `value`, `label`, and optional `description`, `icon`, `detail` and `disabled`. |
| `value` | `string` | — | Controlled selected value. |
| `defaultValue` | `string` | first enabled | Initial uncontrolled selection. |
| `onValueChange` | `(value: string) => void` | — | Receives the selected value when the choice changes. |
| `columns` | `1 \| 2` | 1 | Column count in wide containers; two columns collapse to one when narrow. |
| `name` | `string` | — | Form field name submitted with the selected value. |
| `disabled` | `boolean` | false | Disables every card in the group. |

## Keyboard and accessibility

Tab moves focus to the selected card, or the first enabled card when none is selected. Arrow keys move focus across enabled cards and update the selection immediately, mirroring Left and Right in right-to-left layouts and skipping disabled options; Home and End select the first and last enabled cards. Space selects the focused card. Each card exposes its title as its accessible name and links its description and detail through `aria-describedby`. Keyboard focus brightens the card's edge with a soft misty halo, switching to a system outline in forced-colors mode.

## Motion

Pressing a card softens and slightly compresses its contents inside a fixed hit target. Selecting a card raises surface contrast, gathers a brief monochrome halo around the chosen card and pops the check circle into place without shifting surrounding text or layout. Reduced motion removes scaling, blur, glow and check transitions while keeping every state change immediate.

## Related

[Radio group](/components/radio-group) · [Segmented control](/components/segmented-control)
