# Steps

Show progress through named stages and allow revisiting a stage.

## Usage

```tsx
import { Steps } from '@desolium/iris'

export function Example() {
  return <Steps label="Workflow" items={['Import', 'Adjust', 'Export']} defaultValue={1} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the navigation landmark. |
| `items` | `readonly string[]` | Required | Ordered stage labels. |
| `value` | `number` | — | Controlled zero-based stage index. |
| `defaultValue` | `number` | 0 | Initial zero-based stage when uncontrolled. |
| `onValueChange` | `(value: number) => void` | — | Called with the next stage index. |
| `disabled` | `boolean` | false | Prevents switching stages. |

## Keyboard and accessibility

Stages render inside an ordered list within a navigation landmark. Tab moves between stages and Enter or Space selects the focused stage. The active stage exposes `aria-current="step"` and completed stages announce their completed status to screen readers.

## Motion

The active marker fill and connecting lines transition over 200 ms without shifting labels. Under a mouse the number steps forward by 16% with a soft glow and keeps its color, and a press pushes it back in. Pressing a stage compresses and softens its badge and label inside a fixed button target. Reduced motion switches states directly.

## Related

[Pagination](/components/pagination) · [Tree view](/components/tree-view)
