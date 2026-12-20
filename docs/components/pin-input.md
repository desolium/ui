# PIN input

Collect a numeric verification code with one autofill target.

## Usage

```tsx
import { PinInput } from '@desolium/iris'

export function Example() {
  return <PinInput label="Verification code" defaultValue="248" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the underlying numeric input. |
| `value` | `string` | — | Controlled digit string. |
| `defaultValue` | `string` | `''` | Initial uncontrolled digit string. |
| `onValueChange` | `(value: string) => void` | — | Receives the cleaned digit string on every change. |
| `length` | `number` | `6` | Number of digit cells, clamped between 1 and 8. |
| `name` | `string` | — | Form field name for submission. |
| `disabled` | `boolean` | `false` | Blocks typing, pasting and focus. |
| `onComplete` | `(code: string) => void` | — | Called once when all digit cells are filled. |

## Keyboard and accessibility

A single native input with `autoComplete="one-time-code"` and `inputMode="numeric"` backs all visual cells so SMS autofill, paste and screen readers work in one stop. Type digits, move across cells with Left and Right arrows, select all to replace the code or delete with Backspace. Pasting formatted codes such as `123-456` strips non-digits and fills the cells automatically. Typing a non-digit key or pasting text without digits announces "Digits only." once per collision via a polite status region, and filling all cells announces "Code complete.".

## Motion

The focused cell strengthens its border with a soft halo and displays a steady caret bar when empty. Newly entered digits resolve and pop lightly into their cells, a non-digit key gives the active cell a short refusal shiver, and completing the code sweeps a soft mist glow once across all cells while strengthening the cell borders. Reduced motion skips the resolve, pop, shiver and glow while keeping the completed border state and announcements.

## Related

[Password field](/components/password-field) · [Text area](/components/text-area) · [Tag input](/components/tag-input)
