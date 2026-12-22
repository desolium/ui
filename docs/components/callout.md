# Callout

Explain a change beside the work it affects.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { Button, Callout } from '@desolium/iris'

export function Example() {
  const [visible, setVisible] = useState(true)
  const interacted = useRef(false)
  const showRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!interacted.current) return
    if (visible) boxRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    else showRef.current?.focus()
  }, [visible])

  function toggle(next: boolean) {
    interacted.current = true
    setVisible(next)
  }

  if (!visible) {
    return (
      <div style={{ display: 'grid', placeItems: 'center' }}>
        <Button ref={showRef} onClick={() => toggle(true)}>
          Show notice
        </Button>
      </div>
    )
  }

  return (
    <div ref={boxRef} style={{ display: 'grid', placeItems: 'center', width: '100%' }}>
      <Callout title="Offline mode" tone="caution" onDismiss={() => toggle(false)}>
        Changes will sync when you reconnect.
      </Callout>
    </div>
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible heading and accessible name for the aside. |
| `children` | `ReactNode` | Required | Explanatory text or inline content below the title. |
| `icon` | `ReactNode` | Info icon | Leading graphic; pass `null` to omit the icon column. |
| `action` | `ReactNode` | — | Optional follow-up or recovery control placed beneath the message. |
| `onDismiss` | `() => void` | — | Renders a close button and runs when dismissed. |
| `tone` | `'info' \| 'positive' \| 'caution' \| 'critical'` | — | Optional state color for the icon and a faint light behind it; text stays neutral. |

## Keyboard and accessibility

`Callout` renders an `<aside>` named by its visible title through `aria-labelledby`, with the decorative icon marked `aria-hidden`. When `tone` is provided, only the icon and its faint corner light take color so meaning is never conveyed by color alone and text contrast stays neutral. When `onDismiss` is provided, Tab reaches the close button (`Dismiss <title>`) and Enter or Space activates it. When removing a callout from the DOM, move focus to the next control or a restore trigger as shown in the example.

## Motion

A newly shown callout resolves from 3 px of blur and 3 px of vertical travel over 120 ms, then stays completely still at rest. The dismiss button uses independent press feedback so only the close glyph softens while the message stays sharp. Reduced motion skips the entrance transition and press blur.

## Related

[Empty state](/components/empty-state) · [Skeleton](/components/skeleton) · [Copy field](/components/copy-field)
