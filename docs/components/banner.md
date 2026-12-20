# Banner

Display a slim inline or top-of-workspace announcement bar with an optional action and dismiss control.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { Banner, Button } from '@desolium/iris'

export function Example() {
  const [visible, setVisible] = useState(true)
  const [synced, setSynced] = useState(false)
  const interacted = useRef(false)
  const restoreRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!interacted.current) return
    if (visible) wrapRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    else restoreRef.current?.focus()
  }, [visible])

  if (!visible) {
    return (
      <div style={{ display: 'grid', placeItems: 'center' }}>
        <Button
          ref={restoreRef}
          onClick={() => {
            interacted.current = true
            setSynced(false)
            setVisible(true)
          }}
        >
          Show banner
        </Button>
      </div>
    )
  }

  return (
    <div ref={wrapRef} style={{ width: '100%' }}>
      <Banner
        title={synced ? 'Render nodes synced' : 'Shader cache outdated'}
        tone={synced ? 'positive' : 'caution'}
        action={
          synced
            ? undefined
            : {
                label: 'Rebuild now',
                onClick: () => setSynced(true),
              }
        }
        dismissible
        onDismiss={() => {
          interacted.current = true
          setVisible(false)
        }}
      >
        {synced
          ? 'All 4 preview workers are running the latest pipeline.'
          : 'Rebuild before exporting to match production lighting.'}
      </Banner>
    </div>
  )
}
```

Keep banners monochrome for routine workspace notices, and pass `tone` only when status semantics add clarity. A `tone` colors only the status icon and its subtle corner glow while keeping the text and action button neutral.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Concise heading and accessible region label. |
| `children` | `ReactNode` | — | Optional supporting copy placed inline beside the title. |
| `tone` | `'info' \| 'positive' \| 'caution' \| 'critical'` | — | Colors only the leading status icon and a faint sheen behind it; text remains neutral. |
| `icon` | `ReactNode` | Tone icon | Overrides the leading icon; pass `null` to omit it. |
| `action` | `BannerAction \| ReactNode` | — | Renders a compact action button from `{ label, onClick, disabled }` or mounts a custom control. |
| `dismissible` | `boolean` | `Boolean(onDismiss)` | Shows the dismiss button and enables crisp collapse on close. |
| `onDismiss` | `() => void` | — | Runs after the banner finishes dismissing. |
| `dismissLabel` | `string` | `'Dismiss <title>'` | Accessible label for the close button. |
| `live` | `'polite' \| 'assertive' \| 'off'` | `'polite'` | Controls live-region announcements on the message copy without wrapping action buttons. |

## Keyboard and accessibility

`Banner` renders a `role="region"` named by its title through `aria-labelledby`, while the decorative status icon is marked `aria-hidden`. Live announcements apply only to the title and description (`role="status"` or `role="alert"`), keeping action and close buttons cleanly navigable by Tab, Enter and Space. Dismissing moves focus safely to a nearby control outside the banner before collapsing so keyboard focus never drops to the document body.

## Motion

Banners stay completely still on initial render and at rest. Updating `title` resolves only the new text over 120 ms, and clicking the action or close button applies independent press feedback inside each target. Dismissing collapses the bar cleanly over 120 ms with a light fade and 4 px blur. Reduced motion removes press scaling, blur, title resolve and collapse animation, dismissing in a single frame.

## Related

[Callout](/components/callout) · [Toast](/components/toast) · [Badge](/components/badge)
