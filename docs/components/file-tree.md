# File tree

Explore project folders and files with file-type icons, change markers, filtering and inline rename.

## Usage

```tsx
import { useState } from 'react'
import { FileTree, type FileTreeNode } from '@desolium/iris'

const initialTree: FileTreeNode[] = [
  {
    id: 'src',
    name: 'src',
    kind: 'folder',
    children: [
      {
        id: 'kit',
        name: 'kit',
        kind: 'folder',
        children: [
          { id: 'theme-css', name: 'theme.css', status: 'modified', tone: 'caution' },
          { id: 'file-tree-tsx', name: 'file-tree.tsx', status: 'added', tone: 'positive' },
          { id: 'curve-editor-tsx', name: 'curve-editor.tsx', status: 'untracked' },
        ],
      },
      { id: 'index-ts', name: 'index.ts', status: 'modified' },
    ],
  },
  {
    id: 'assets',
    name: 'assets',
    kind: 'folder',
    children: [
      { id: 'ridge-svg', name: 'ridge.svg' },
      { id: 'orbit-wav', name: 'orbit.wav' },
    ],
  },
  { id: 'package-json', name: 'package.json', status: 'conflict', tone: 'critical' },
  { id: 'readme-md', name: 'README.md' },
]

function renameNode(nodes: readonly FileTreeNode[], id: string, nextName: string): FileTreeNode[] {
  return nodes.map((node) => {
    if (node.id === id) return { ...node, name: nextName }
    if (node.children) return { ...node, children: renameNode(node.children, id, nextName) }
    return node
  })
}

export function Example() {
  const [items, setItems] = useState<FileTreeNode[]>(initialTree)
  const [selected, setSelected] = useState('file-tree-tsx')

  return (
    <FileTree
      label="Workspace"
      items={items}
      value={selected}
      onValueChange={setSelected}
      defaultExpanded={['src', 'kit']}
      searchable
      onRename={(id, nextName) => setItems((prev) => renameNode(prev, id, nextName))}
    />
  )
}
```

Use `FileTree` when a sidebar needs project explorer features such as change markers, folder counts, live filtering and inline renaming. Leave `tone` unset to keep status badges monochrome, or pass a tone only for entries that require attention. For a lightweight nested outline without toolbar controls, use [Tree view](/components/tree-view).

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name and header title for the file explorer. |
| `items` | `readonly FileTreeNode[]` | Required | Hierarchical nodes with `id`, `name`, optional `kind` (`'file' \| 'folder'`), `children`, `status` (`'modified' \| 'added' \| 'untracked' \| 'conflict'`), `tone`, `icon` and `disabled`. |
| `value` | `string` | — | Controlled ID of the selected node. |
| `defaultValue` | `string` | `''` | Initial selected node ID when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when a node is selected. |
| `expanded` | `readonly string[]` | — | Controlled list of expanded folder IDs. |
| `defaultExpanded` | `readonly string[]` | `[]` | Initial expanded folder IDs when uncontrolled. |
| `onExpandedChange` | `(expanded: string[]) => void` | — | Called when folders expand, collapse or collapse all runs. |
| `onOpen` | `(node: FileTreeNode) => void` | — | Called when a file is double-clicked or activated with Enter. |
| `onRename` | `(id: string, nextName: string) => void` | — | Enables inline rename via `F2` or the header rename button. |
| `searchable` | `boolean` | `false` | Renders a live filter input that auto-expands matching folder branches. |
| `searchPlaceholder` | `string` | `'Filter files'` | Placeholder text inside the filter field. |
| `empty` | `ReactNode` | Contextual message | Content shown when `items` is empty or the filter matches no entries. |
| `disabled` | `boolean` | `false` | Disables navigation, expansion, filtering and renaming. |

## Keyboard and accessibility

The list uses WAI-ARIA `role="tree"` and `role="treeitem"` with `aria-level`, `aria-posinset`, `aria-setsize`, `aria-selected` and `aria-expanded` on folders. A single roving `tabindex` keeps the tree to one Tab stop. Press ArrowDown and ArrowUp to move across visible enabled rows, Home and End to jump to the first and last rows, ArrowRight to open a collapsed folder or step into its first child, ArrowLeft to collapse an open folder or jump to its parent (mirrored automatically in right-to-left layouts), `*` to expand sibling folders at the current level, Space to select, Enter to toggle a folder or open a file, and type characters to jump via multi-character typeahead. When `onRename` is set, press `F2` or activate the header rename button to edit a node's name inline; Enter commits, Escape cancels and both return focus to the tree item. Status badges include full status text (`modified`, `added`, `untracked`, `conflict`) and folder counts for screen readers.

## Motion

`FileTree` stays still at rest. Toggling a folder rotates its chevron over 200 ms with a damped spring, activating a row softens its leading icon cluster inside a fixed target and selecting a row reveals the leading 2 px bar over 120 ms. Submitting an empty rename triggers a brief sideways refusal shiver on the inline field. Reduced motion via the system preference or `data-motion="reduced"` disables rotation, scaling, blur and refusal motion while keeping selection and state changes immediate.

## Related

[Tree view](/components/tree-view) · [Item list](/components/item-list) · [Sidebar](/components/sidebar)
