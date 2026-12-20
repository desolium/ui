# Password field

Let people inspect a password without leaving the field.

## Usage

```tsx
import { PasswordField } from '@desolium/iris'

export function Example() {
  return (
    <PasswordField label="Password" autoComplete="current-password" placeholder="Enter password" />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible label and accessible name for the input. |
| `hint` | `string` | — | Supporting text shown below the field. |
| `error` | `string` | — | Replaces the hint, marks the field invalid and displays a warning icon. |
| `prefix` | `ReactNode` | — | Leading decoration placed before the input. |
| `disabled` | `boolean` | `false` | Blocks editing and disables the visibility toggle. |
| `...props` | `InputHTMLAttributes` | — | Native input attributes including `value`, `defaultValue`, `onChange`, `maxLength`, `autoComplete` (defaults to `'current-password'`), `name` and `ref`. |

## Keyboard and accessibility

Focus enters the input first and moves to the visibility toggle on Tab. Pressing Space or Enter on the toggle switches between masked and plain text, updating `aria-pressed` and its accessible label between "Show password" and "Hide password". Clicking the toggle with a pointer keeps focus and the typing position inside the input.

## Motion

Toggling visibility resolves the incoming eye icon over 120 ms while the input border, text and caret stay still. Pressing the visibility button softens the icon inside its fixed target. Reduced motion disables the icon resolve and press soften.

## Related

[Text field](/components/text-field) · [Text area](/components/text-area) · [PIN input](/components/pin-input)
