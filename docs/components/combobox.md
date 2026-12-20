# Combobox

Filter a long option list before choosing one item.

## Usage

```tsx
import { Combobox } from '@desolium/iris'

export function Example() {
  return (
    <Combobox
      label="Typeface"
      defaultValue="Geist"
      options={['Geist', 'Inter', 'Manrope', 'Newsreader', 'Source Serif'].map((label) => ({
        label,
        value: label,
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the combobox trigger, popover and listbox. |
| `value` | `string` | — | Controlled selected option value. |
| `defaultValue` | `string` | `''` | Initial uncontrolled selection. |
| `onValueChange` | `(value: string) => void` | — | Receives the newly selected option value. |
| `options` | `readonly Choice[]` | Required | Option labels and values with optional icons and disabled states. |
| `placeholder` | `string` | `'Choose…'` | Prompt displayed when no option is selected. |
| `name` | `string` | — | Renders a hidden form input with the selected value. |
| `disabled` | `boolean` | `false` | Blocks opening the list and changing the selection. |

## Keyboard and accessibility

Activate the trigger with Enter, Space, ArrowDown or ArrowUp to open the filterable list. Focus moves immediately to the search input so typing filters options on the first keystroke. Use ArrowUp and ArrowDown to step through matching options, Enter to select and close, or Escape to dismiss and return focus to the trigger.

## Motion

The floating list resolves from its anchor over 220 ms and finishes entrance immediately if typing or pointer input begins early. Selecting an item updates the trigger label with a brief 120 ms resolve and draws the checkmark in place. Reduced motion removes panel blur and transition travel.

## Related

[Select](/components/select) · [Multi select](/components/multi-select) · [Command menu](/components/command-menu)
