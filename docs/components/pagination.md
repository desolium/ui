# Pagination

Move through a numbered set of result pages.

## Usage

```tsx
import { Pagination } from '@desolium/iris'

export function Example() {
  return <Pagination label="Photo pages" count={12} defaultValue={4} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the navigation landmark. |
| `count` | `number` | Required | Total number of pages, clamped to at least 1. |
| `value` | `number` | — | Controlled one-based page number. |
| `defaultValue` | `number` | 1 | Initial one-based page when uncontrolled. |
| `onValueChange` | `(value: number) => void` | — | Called with the next page number. |
| `disabled` | `boolean` | false | Disables all page and step buttons. |

## Keyboard and accessibility

Tab moves through the previous button, visible page numbers and next button; Enter or Space activates the focused button. The active page carries `aria-current="page"`, previous and next disable at either limit and the readout announces page changes politely. When activating Previous or Next reaches a boundary and disables that button, focus moves to the opposite step button instead of dropping. In right-to-left layouts, the previous and next chevrons mirror automatically.

## Motion

The active page highlight moves in a single frame, so fast paging never shows two marked pages, and the tabular counter updates without shifting neighboring widths. Pressing a button softens its inner label or chevron while the target and focus edge stay fixed. Reduced motion removes transitions and press scaling.

## Related

[Steps](/components/steps) · [Tree view](/components/tree-view)
