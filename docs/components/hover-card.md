# Hover card

Preview extra information about a link before following it.

## Usage

```tsx
import { HoverCard } from '@desolium/iris'

export function Example() {
  return (
    <div className="iris" style={{ display: 'grid', placeItems: 'center' }}>
      <HoverCard
        trigger={
          <a
            style={{ textDecoration: 'underline', textUnderlineOffset: 4 }}
            href="/components/dial"
          >
            Explore the dial
          </a>
        }
      >
        <div style={{ display: 'grid', gap: 4 }}>
          <strong style={{ fontWeight: 550 }}>Dial</strong>
          <span className="ir-muted" style={{ fontSize: 13 }}>
            A rotary control for bounded adjustments with pointer drag and arrow keys.
          </span>
        </div>
      </HoverCard>
    </div>
  )
}
```

Use hover cards only for supplementary previews. Keep essential labels and actions visible in the link itself so touch and keyboard users are not blocked.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `trigger` | `ReactElement` | Required | Link or control that forwards its ref and event handlers. |
| `children` | `ReactNode` | Required | Preview content rendered inside the floating surface. |
| `delay` | `number` | 160 | Hover delay in milliseconds before opening. |
| `side` | `'top' \| 'right' \| 'bottom' \| 'left'` | bottom | Preferred placement relative to the trigger. Flips if space is tight. |
| `align` | `'start' \| 'center' \| 'end'` | center | Alignment along the anchor edge. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Reports visibility changes. |

## Keyboard and accessibility

Focusing the trigger link opens the preview after the configured delay, and moving the pointer onto the card keeps it open. Blurring the trigger, moving the pointer away or pressing Escape closes the card. Touch interactions follow the link directly without getting stuck on a hover state.

## Motion

A 160 ms open delay avoids accidental flashes as the pointer crosses links, paired with a 100 ms close delay while moving onto the preview. The surface expands from the trigger side and sharpens from 6 px of blur over 220 ms (resolving immediately on direct input), then fades over 140 ms when closing. Reduced motion removes travel and blur.

## Related

[Tooltip](/components/tooltip) · [Popover](/components/popover)
