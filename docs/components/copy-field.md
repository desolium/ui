# Copy field

Copy a command or identifier without retyping it.

## Usage

```tsx
import { CopyField } from '@desolium/iris'

export function Example() {
  return <CopyField label="Install" value="npm install ./iris.tgz" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible label linked to the read-only input and used to name the copy button. |
| `value` | `string` | Required | Read-only string shown in monospace and written to the clipboard. |
| `onCopy` | `(text: string) => void` | — | Runs after the value is written to the clipboard. |
| `disabled` | `boolean` | `false` | Disables both the input and the copy button. |

## Keyboard and accessibility

The visible `<label>` is associated with the read-only `<input>` through `htmlFor`, so clicking the label or tabbing into the field selects the full string for manual copying. Focus renders as a single soft misty halo on the field wrapper without a hard inner outline, preserving a system outline in forced-colors mode. Tab moves next to the `Copy <label>` button, which keeps its focus edge and activates on Enter or Space. When clipboard access succeeds, a polite `role="status"` message announces `Copied`; if clipboard access is blocked, the field focuses and selects the value, shows a dashed error border and announces `Copy failed — selected`.

## Motion

Clicking the copy button softens the icon briefly while keeping the target fixed. On a successful copy, a soft band of light passes once across the field over 460 ms while keeping the monospace text razor-sharp, and the check mark pops into place alongside `Copied` before resetting after 2.1 seconds. If copying fails, the field gives a short sideways shiver while selecting the value and displaying `Copy failed — selected`. Reduced motion skips the light sweep, pop and shiver while preserving the status text, icon swap, selection and dashed error border.

## Related

[Callout](/components/callout) · [Skeleton](/components/skeleton) · [Toast](/components/toast)
