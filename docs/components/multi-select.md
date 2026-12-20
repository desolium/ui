# Multi select

Choose several options from a filterable list without closing the menu.

## Usage

```tsx
import { useState } from 'react'
import { Film, Globe, Image, Layers, Music, Sparkles } from 'lucide-react'
import { MultiSelect } from '@desolium/iris'

const passes = [
  { value: 'motion', label: 'Motion', icon: <Film size={16} /> },
  { value: 'shaders', label: 'Shaders', icon: <Sparkles size={16} /> },
  { value: 'lighting', label: 'Lighting', icon: <Image size={16} /> },
  { value: 'audio', label: 'Audio', icon: <Music size={16} /> },
  { value: 'layers', label: 'Layers', icon: <Layers size={16} /> },
  { value: 'regions', label: 'Regions', icon: <Globe size={16} /> },
]

export function Example() {
  const [selected, setSelected] = useState(['motion', 'shaders', 'lighting', 'audio'])
  return (
    <MultiSelect
      label="Export passes"
      options={passes}
      value={selected}
      onValueChange={setSelected}
      max={4}
      placeholder="Choose passes…"
    />
  )
}
```

Use multi select when the user may pick several values from a shared set and filter by name. Set `max` to cap how many items can be selected at once.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the trigger, popover and listbox. |
| `options` | `readonly Choice[]` | Required | Choices with unique `value`, `label`, optional `icon` and `disabled`. |
| `value` | `string[]` | — | Controlled list of selected values. |
| `defaultValue` | `string[]` | `[]` | Initial selected values when uncontrolled. |
| `onValueChange` | `(value: string[]) => void` | — | Receives the updated array whenever a choice is toggled or cleared. |
| `placeholder` | `string` | `'Select…'` | Shown in muted text when nothing is selected. |
| `max` | `number` | — | Maximum number of selections; unselected items dim and refuse selection once reached. |
| `disabled` | `boolean` | `false` | Blocks opening and changing selections. |
| `name` | `string` | — | Emits one hidden form input per selected value. |

## Keyboard and accessibility

Click the trigger or press Enter, Space, Down or Up arrow to open the popover and focus the search input. Type to filter options, and move the highlight with Up, Down, Home or End. Press Enter to toggle the highlighted option at any time, or Space to toggle when the search query is empty. Press Backspace on an empty query to remove the most recently added choice. Checked options expose their checked state to assistive technology; when `max` is reached, unselected items remain reachable with a limit cue in their accessible name, and attempting to pick one updates the footer status to note the limit once per collision until a selection is removed or the popover closes. Tab reaches the Clear button in the footer, which empties the selection and returns focus to the search input. Press Escape to close the popover and return focus to the trigger. The trigger truncates long labels cleanly beside the overflow badge and announces the label and chosen items, while the footer maintains a polite live count.

## Motion

Opening resolves the floating panel from 6 px of blur over 220 ms, and typing or clicking finishes the entrance immediately so the search field stays sharp. The trigger label softens briefly on press while its chevrons converge as the list opens, and toggling an option traces its check in place. Attempting to select an option once `max` is reached refuses the option row with a short sideways shiver while the footer count pops and holds higher contrast at the limit. Reduced motion skips the entrance blur, chevron motion, check trace, press softening, shiver and pop while keeping the dimmed options, higher-contrast count and limit status.

## Related

[Combobox](/components/combobox) · [Select](/components/select) · [Tag input](/components/tag-input)
