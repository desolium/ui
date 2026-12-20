# Layer list

Reorder a composition and toggle individual layer visibility.

## Usage

```tsx
import { Type, Cloud, Mountain } from 'lucide-react'
import { LayerList } from '@desolium/iris'

export function Example() {
  return (
    <LayerList
      label="Layers"
      defaultValue={[
        { id: 'title', label: 'Heading', icon: <Type size={16} /> },
        { id: 'mist', label: 'Mist', icon: <Cloud size={16} /> },
        { id: 'ridge', label: 'Ridge', icon: <Mountain size={16} /> },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the ordered layer list. |
| `value` | `Layer[]` | — | Ordered layers with `id`, `label`, optional `icon` and `hidden` flag. |
| `defaultValue` | `Layer[]` | `[]` | Initial uncontrolled layers. |
| `onValueChange` | `(value: Layer[]) => void` | — | Receives the updated layer list after reordering or toggling visibility. |
| `disabled` | `boolean` | `false` | Disables visibility toggles and reorder buttons across every row. |

## Keyboard and accessibility

Tab moves through each layer's visibility toggle (`aria-pressed`), Move up button and Move down button, each carrying the layer's name in its `aria-label`. When a layer reaches the top or bottom boundary and its active move button becomes disabled, focus transfers automatically to the opposite move button on that same layer instead of dropping to the document.

## Motion

Rows update immediately when reordered and hidden layer labels fade gently to reduced opacity. Action buttons soften and compress their icon on press while keeping row targets fixed; reduced motion makes opacity and press changes instantaneous.

## Related

[Alignment grid](/components/alignment-grid) · [Gradient editor](/components/gradient-editor)
