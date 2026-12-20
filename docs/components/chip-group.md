# Chip group

Filter or toggle a wrapping set of attributes in single or multiple selection mode.

## Usage

```tsx
import { useState } from 'react'
import { Image, Film, AudioLines, FileText, Layers } from 'lucide-react'
import { ChipGroup, type ChipOption } from '@desolium/iris'

const initialMedia: ChipOption[] = [
  { value: 'stills', label: 'Stills', icon: <Image size={15} />, count: 24 },
  { value: 'motion', label: 'Motion', icon: <Film size={15} />, count: 9 },
  { value: 'audio', label: 'Audio', icon: <AudioLines size={15} />, count: 14 },
  { value: 'layers', label: 'Layers', icon: <Layers size={15} />, count: 6 },
  { value: 'notes', label: 'Notes', icon: <FileText size={15} />, count: 3 },
]

export function Example() {
  const [selected, setSelected] = useState<string[]>(['stills', 'motion'])

  return (
    <div className="iris ir-stack">
      <ChipGroup
        label="Asset type"
        multiple
        size="small"
        options={initialMedia}
        value={selected}
        onValueChange={setSelected}
        onClear={() => setSelected([])}
      />
      <span className="ir-value">
        {selected.length > 0
          ? `${selected.length} active ${selected.length === 1 ? 'filter' : 'filters'}`
          : 'Showing all 56 assets'}
      </span>
    </div>
  )
}
```

Use single selection when only one category applies at a time, or pass `multiple` for additive attribute filters. Supply `onRemove` to attach a close action to removable chips and `onClear` to reveal a reset action whenever at least one chip is active.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible group name applied via `aria-label`. |
| `options` | `readonly ChipOption[]` | Required | Ordered items with `value`, `label`, and optional `icon`, `count`, `disabled` and `removable`. |
| `multiple` | `boolean` | `false` | Allows toggling several chips at once instead of a single active chip. |
| `value` | `string \| null \| readonly string[]` | — | Controlled selection (`string \| null` in single mode, `readonly string[]` when `multiple` is true). |
| `defaultValue` | `string \| null \| readonly string[]` | `null` / `[]` | Initial uncontrolled selection. |
| `onValueChange` | `(value: string \| null) => void \| (value: string[]) => void` | — | Fires with the updated value whenever a chip is toggled or cleared. |
| `size` | `'small' \| 'medium'` | `'medium'` | Uses 40 px form height or 32 px toolbar height. |
| `disabled` | `boolean` | `false` | Disables selection, removal and clearing for the entire group. |
| `onRemove` | `(value: string) => void` | — | Adds a remove button to chips unless `option.removable` is `false`. |
| `onClear` | `() => void` | — | Shows a clear button while at least one chip is selected and runs when cleared. |
| `clearLabel` | `string` | `'Clear'` | Visible label for the clear action. |

## Keyboard and accessibility

Tab enters the group on the first selected or first enabled chip through roving `tabIndex`. Arrow keys move focus across enabled chips in reading order (mirroring Left and Right in right-to-left layouts), while Home and End jump to the first and last enabled chip. Space or Enter toggles the focused chip and updates `aria-pressed`. On a removable chip, Backspace or Delete triggers `onRemove`, Tab reaches its remove button directly, and removing or clearing moves focus cleanly to a remaining chip while announcing the change politely.

## Motion

Initial render stays completely still. Pressing a chip, remove button or clear button compresses and softens only its inner content inside a fixed target over 40 ms and springs back on release. Selecting a chip settles into a high-contrast monochrome fill over `--iris-fast` with a brief halo glow, and newly revealed chips or clear controls resolve gently over 120 ms. Reduced motion removes glow, press scaling, blur and resolve animations while preserving instant state and focus cues.

## Related

[Toggle group](/components/toggle-group) · [Filter bar](/components/filter-bar) · [Tag input](/components/tag-input)
