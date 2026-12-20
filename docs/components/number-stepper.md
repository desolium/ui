# Number stepper

Fine-tune a bounded numeric value with direct entry or fixed increments.

## Usage

```tsx
import { NumberStepper } from '@desolium/iris'

export function Example() {
  return <NumberStepper label="Gutter" defaultValue={16} step={2} max={64} unit="px" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible label associated with the numeric input and step buttons. |
| `value` | `number` | — | Controlled numeric value. |
| `defaultValue` | `number` | min | Initial uncontrolled value. |
| `onValueChange` | `(value: number) => void` | — | Receives the clamped, step-aligned value after stepping or committing a draft. |
| `min` | `number` | 0 | Lowest allowed value. |
| `max` | `number` | 100 | Highest allowed value. |
| `step` | `number` | 1 | Increment used for buttons, arrow keys and snapping typed drafts. |
| `unit` | `string` | — | Suffix shown beside the number and included in `aria-valuetext`. |
| `disabled` | `boolean` | false | Disables typing and both step buttons. |
| `name` | `string` | — | Form field name submitted with the numeric input. |
| `size` | `'small' \| 'medium'` | `'medium'` | 40 px for forms or 32 px for rows. |
| `hideLabel` | `boolean` | false | Keeps the label for assistive tech only, when a row already shows it. |

## Keyboard and accessibility

Clicking the label or tabbing focuses the numeric spinbutton, while Tab also reaches the decrease and increase buttons when enabled. Arrow Up and Arrow Down adjust by one `step`; Shift with arrows or Page Up and Page Down adjust by ten steps; Home and End jump to `min` and the highest valid step within `max`. Enter or blur commits a typed draft and snaps it to the step grid. Escape discards an uncommitted draft without stopping Escape from closing an enclosing dialog when no draft is active. Each step button disables once the limit is reached, and pushing or committing past `min` or `max` announces the reached bound once per collision through a polite live region.

## Motion

Typed digits and tabular numerals stay sharp during entry and focus. Pressing either step button softens and compresses its icon inside a fixed thirty-two-pixel target, while the field border and subtle halo strengthen on focus. Pushing past `min` or `max` leans the stepper 3 px toward the blocked end and briefly marks that inner edge; reduced motion keeps the inner edge mark while removing leaning, contact scaling, blur and border transitions.

## Related

[Slider](/components/slider) · [Radio group](/components/radio-group) · [Toggle group](/components/toggle-group)
