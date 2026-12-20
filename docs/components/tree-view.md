# Tree view

Browse nested files using expandable branches.

## Usage

```tsx
import { TreeView } from '@desolium/iris'

export function Example() {
  return (
    <TreeView
      label="Project files"
      defaultExpanded={['assets']}
      defaultValue="logo"
      items={[
        {
          id: 'assets',
          label: 'Assets',
          children: [
            { id: 'logo', label: 'Logo.svg' },
            { id: 'cover', label: 'Cover.jpg' },
          ],
        },
        { id: 'notes', label: 'Notes.md' },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the tree. |
| `items` | `readonly TreeNode[]` | Required | Hierarchical nodes with `id`, `label` and optional `children`. |
| `value` | `string` | — | Controlled selected node ID. |
| `defaultValue` | `string` | — | Initial selected node ID when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when a leaf node is selected. |
| `defaultExpanded` | `readonly string[]` | — | Branch IDs expanded on first render. |

## Keyboard and accessibility

Tab enters the tree on a single roving focus stop. Up and Down move through visible nodes, Home and End jump to the first and last visible node, Right opens a closed branch or moves to its first child, Left closes an open branch or moves to its parent, `*` expands sibling branches at the current level and typing a character jumps to the next matching label. In right-to-left layouts, Left and Right swap to match the visual direction. Each row exposes `role="treeitem"`, `aria-level`, `aria-posinset`, `aria-setsize`, `aria-selected` and `aria-expanded` on branches.

## Motion

The selected surface starts beside the row's own icon, so its depth stays readable, while the indent before it still takes a click. Branch chevrons rotate over 200 ms with a short spring when toggled and mirror cleanly in right-to-left layouts. Pressing a row softens its icon cluster inside a fixed target. Reduced motion disables chevron rotation and press scaling.

## Related

[Pagination](/components/pagination) · [Steps](/components/steps)
