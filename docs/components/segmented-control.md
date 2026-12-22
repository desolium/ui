# Segmented control

Switch modes while keeping every option in view.

## Usage

```tsx
import { List, LayoutGrid } from 'lucide-react'
import { SegmentedControl } from '@desolium/iris'

const modes = [
  { label: 'List', value: 'list', icon: <List size={16} /> },
  {
    label: 'Board',
    value: 'board',
    icon: (
      <svg
        viewBox="0 0 24 24"
        width={16}
        height={16}
        stroke="currentColor"
        fill="none"
        aria-hidden
      >
        <rect x="3" y="4" width="4" height="13" rx="1.4" />
        <rect x="10" y="4" width="4" height="16" rx="1.4" />
        <rect x="17" y="4" width="4" height="9" rx="1.4" />
      </svg>
    )
  },
  { label: 'Grid', value: 'grid', icon: <LayoutGrid size={16} /> }
]
export function Example() {
  return (
    <div style={{ maxWidth: 312, marginInline: 'auto' }}>
      <SegmentedControl label="View" options={modes} />
    </div>
  )
}
```

Use short, parallel labels. The first enabled item starts selected unless you provide a value. The example pairs two `lucide-react` icons with a custom board symbol. Icons drop away in narrow groups. Use Select when even the labels no longer fit side by side.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `options` | `readonly Choice[]` | Required | Each option has value and label strings, with optional icon and disabled. Keep values unique. |
| `value` | `string` | — | Controlled selection. |
| `defaultValue` | `string` | First enabled option | Initial selection in uncontrolled mode. |
| `onValueChange` | `(value: string) => void` | — | Receives the selected value. |
| `disabled` | `boolean` | false | Blocks interaction. |
| `name` | `string` | — | Name used when submitting a form. |
| `size` | `'small' \| 'medium'` | `'medium'` | 40 px for forms or 32 px for toolbars. The height includes the track, so it lines up with buttons and fields of the same size. |
| `fit` | `boolean` | `false` | Hugs the labels instead of filling the parent. |
| `iconOnly` | `boolean` | `false` | Shows only the icons. Each label stays available as a name and a tooltip. |

## Keyboard and accessibility

Tab moves to the selected radio button. Left and Right move focus and selection together along the reading direction (reversing in RTL), wrapping at the ends and skipping disabled options. Home and End select the first and last available options. The group uses `aria-label` from `label`.

## Motion

A tap or key press softens the chosen option. The highlight moves beneath the labels over 150 ms. Its edge softens by 1.4 px during travel and sharpens as it settles. A new selection redirects the same highlight from its current position. Reduced motion places it directly under the new choice.

## Related

[Tabs](/components/tabs) · [Select](/components/select)
