# Text area

Write a short note with a visible character budget and validation state.

## Usage

```tsx
import { TextArea } from '@desolium/iris'

export function Example() {
  return <TextArea label="Caption" maxLength={120} defaultValue="First light over the valley." />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible label and accessible name for the field. |
| `rows` | `number` | `3` | Initial visible row count. |
| `maxLength` | `number` | — | Maximum character count; displays a live tabular counter when set. |
| `hint` | `string` | — | Supporting text shown below the field. |
| `error` | `string` | — | Replaces the hint, sets `aria-invalid` and displays a warning icon. |
| `...props` | `TextareaHTMLAttributes` | — | Native textarea attributes including `value`, `defaultValue`, `onChange`, `disabled`, `name` and `ref`. |

## Keyboard and accessibility

Clicking the label focuses the textarea. Enter inserts a line break. The label stays separate from the character counter so the field's accessible name does not change while typing, while `aria-describedby` links both the counter and any hint or error message. Typing or pasting past `maxLength` announces the reached limit once per collision via a polite status region, without announcing during IME composition or repeating on every key press. Disabled textareas lock vertical resizing.

## Motion

Focus strengthens the border and adds a soft halo while the text, caret and character counter update immediately with no transition delay. The counter steps up in contrast as the value nears `maxLength` and settles at full contrast with a firmer field border at the limit. Typing or pasting past the limit gives the textarea a brief horizontal refusal shiver while the counter pops once, and a newly appearing `error` refuses once; reduced motion skips the shiver and pop while keeping the counter contrast, border change and announcement.

## Related

[Prompt composer](/components/prompt-composer) · [Password field](/components/password-field) · [PIN input](/components/pin-input)
