# Avatar group

Show collaborators with initials and expandable details.

## Usage

```tsx
import { AvatarGroup } from '@desolium/iris'

export function Example() {
  return (
    <AvatarGroup
      label="Contributors"
      people={['Mae Chen', 'Leo Park', 'Mira Cole', 'Kai Reed', 'Ali Khan'].map((name, i) => ({
        name,
        detail: i < 2 ? 'Design' : 'Engineering',
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the trigger button and popover. |
| `people` | `readonly { name: string; photo?: string; detail?: ReactNode }[]` | Required | Collaborators with optional photo URLs and secondary details. |
| `limit` | `number` | `3` | Maximum avatars shown before the `+N` overflow badge. |

## Keyboard and accessibility

The overlapping stack is one focusable button with a concise accessible name combining `label` and the collaborator count while hiding duplicate decorative initials from assistive technology. Press Enter or Space to open the popover listing every collaborator in a semantic list, and press Escape to close the popover and return focus to the stack. Broken photo URLs fall back cleanly to initials.

## Motion

The stack stays still at rest. Hovering an individual avatar lifts it slightly along the vertical axis with a damped rebound, and pressing the stack softly compresses the group while keeping its button target fixed. Opening the popover resolves the floating surface over 220 ms. Reduced motion disables lift, press scaling and popover transitions.

## Related

[Popover](/components/popover) · [Data table](/components/data-table) · [Stat card](/components/stat-card)
