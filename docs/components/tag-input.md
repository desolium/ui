# Tag input

Collect a list of short, editable keywords.

## Usage

```tsx
import { TagInput } from '@desolium/iris'

export function Example() {
  return <TagInput label="Keywords" defaultValue={['Film', 'Grain']} max={5} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the tag entry field. |
| `value` | `string[]` | — | Controlled list of tags. |
| `defaultValue` | `string[]` | `[]` | Initial uncontrolled tags. |
| `onValueChange` | `(value: string[]) => void` | — | Receives the updated tag list when tags are added or removed. |
| `max` | `number` | unlimited | Maximum number of tags; locks entry when reached. |
| `placeholder` | `string` | `'Add tag'` | Prompt shown while below the limit. |
| `disabled` | `boolean` | `false` | Blocks adding and removing tags. |

## Keyboard and accessibility

Press Enter or comma to commit the current draft as a tag, or paste comma- or newline-separated values to add several tags at once. Escape clears an uncommitted draft, and Backspace on an empty input removes the last tag while keeping focus in the field. Tab reaches each tag's remove button; removing a tag moves focus to the next tag's remove button or back to the input, and announces the change via a polite status region. Submitting a duplicate tag keeps the draft for editing, highlights the matching chip and announces it once per collision; attempting to type, commit or paste past `max` announces the tag limit once until a tag is removed.

## Motion

Newly added tags resolve into place over 120 ms and wrap onto additional rows as width fills. Submitting a duplicate pops and highlights the existing chip while the draft gives a brief refusal shiver; attempting to add past `max` refuses the whole field while marking the field border and "Limit reached" placeholder at higher contrast. Reduced motion skips the resolve, pop and shiver while keeping the duplicate highlight, limit styling and status announcements.

## Related

[Prompt composer](/components/prompt-composer) · [Combobox](/components/combobox) · [Text field](/components/text-field)
