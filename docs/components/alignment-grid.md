# Alignment grid

Choose one of nine anchors for an object.

## Usage

```tsx
import { AlignmentGrid } from '@desolium/iris'

export function Example() {
  return <AlignmentGrid label="Transform origin" defaultValue="top right" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the radio group. |
| `value` | `Anchor` | — | Controlled selection. |
| `defaultValue` | `Anchor` | `center` | Initial uncontrolled value. |
| `onValueChange` | `(value: Anchor) => void` | — | Receives the next anchor. |
| `disabled` | `boolean` | `false` | Blocks changes. |

## Keyboard and accessibility

The grid is a `radiogroup` with roving focus on the selected anchor. Arrow keys move across rows and columns (respecting right-to-left horizontal order), and Home and End jump to `top left` and `bottom right`. Every button carries the spoken name of its anchor.

## Motion

Landing on a new anchor pops the active point inside its fixed cell and gathers a brief misty glow around the 3×3 frame while the anchor caption resolves cleanly into focus. Reduced motion removes the pop, glow, scaling and text resolve blur so every state change settles immediately.

## Related

[Aspect ratio](/components/aspect-ratio) · [XY pad](/components/xy-pad)
