# Carousel

Browse a sequence of illustrations one slide at a time.

## Usage

```tsx
import { Carousel } from '@desolium/iris'

export function Example() {
  return (
    <Carousel
      label="Studies"
      items={['Orbit', 'Axis', 'Halo'].map((label, i) => ({
        label,
        content: (
          <svg viewBox="0 0 240 90" width="100%" aria-hidden="true">
            {Array.from({ length: 24 }, (_, n) => (
              <ellipse
                key={n}
                cx={120}
                cy={45}
                rx={35}
                ry={8 + i * 6}
                fill="none"
                stroke="currentColor"
                strokeOpacity={0.45}
                transform={`rotate(${n * (7.5 - i * 2)} 120 45)`}
              />
            ))}
          </svg>
        ),
      }))}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the carousel region. |
| `items` | `readonly { label: string; content: ReactNode }[]` | Required | Slide names and content rendered one at a time. |
| `value` | `number` | — | Controlled zero-based slide index. |
| `defaultValue` | `number` | 0 | Initial zero-based slide when uncontrolled. |
| `onValueChange` | `(value: number) => void` | — | Called with the next slide index. |
| `loop` | `boolean` | true | Wrap seamlessly between the first and last slides. |

## Keyboard and accessibility

The region uses `aria-roledescription="carousel"` and each slide exposes `role="group"` with `aria-roledescription="slide"` and its position. Previous and next buttons provide a full non-drag alternative; when focus is on the navigation bar, Left and Right arrows move between slides (reversed in right-to-left layouts) and Home and End jump to the first and last slide. When `loop` is false and reaching an endpoint disables the pressed button, focus moves to the opposite control instead of dropping.

## Motion

Pointer drags use pointer capture and track the pointer directly with no transition, applying subtle resistance at blocked non-looping ends and advancing once released past 36 px. Incoming slides resolve inside a fixed frame over 200 ms. Reduced motion removes drag offset, transitions and slide entrance animation while keeping swipe and keyboard switching intact.

## Related

[Pagination](/components/pagination) · [Steps](/components/steps)
