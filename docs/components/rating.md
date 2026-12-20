# Rating

Collect a whole-star score on a bounded monochrome scale.

## Usage

```tsx
import { Rating } from '@desolium/iris'

export function Example() {
  return <Rating label="Image quality" defaultValue={4} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the rating radio group for assistive technology. |
| `value` | `number` | — | Controlled whole-star score clamped between `0` and `max`. |
| `defaultValue` | `number` | 0 | Initial uncontrolled score (`0` leaves every star empty). |
| `onValueChange` | `(value: number) => void` | — | Receives the chosen score from `1` to `max`. |
| `max` | `number` | 5 | Number of stars, clamped between `1` and `10`. |
| `disabled` | `boolean` | false | Blocks selection and hover previews. |
| `name` | `string` | — | Form field name. |

## Keyboard and accessibility

Tab moves focus to the currently checked star, or the first star when unrated. Arrow keys move across stars and update the score immediately, mirroring Left and Right in right-to-left layouts, and Home and End jump to `1` and `max`. Space selects the focused star. Each star exposes an explicit score label such as `"4 of 5 stars"` and shows a brightened focus edge with a soft misty halo (or a system outline in forced-colors mode).

## Motion

Hovering with a mouse previews a score by filling stars up to the pointer and lifting the hovered star slightly without committing the value. Pressing a star softens and compresses it inside a fixed forty-pixel target, and choosing a score sends a brief staggered pop ripple from the first star up to the selected star. Reduced motion removes lift, press blur, ripple scaling and fill transitions.

## Related

[Radio group](/components/radio-group) · [Toggle group](/components/toggle-group) · [Choice cards](/components/choice-cards)
