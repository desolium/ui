# Badge

Pair a status label with a symbol and a hint of color.

## Usage

```tsx
import { Badge } from '@desolium/iris'

export function Example() {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        gap: 8,
        flexWrap: 'wrap',
        containerType: 'inline-size',
      }}
    >
      <Badge status="ready" />
      <Badge status="building" />
      <Badge status="failed" />
    </div>
  )
}
```

Use one status per item. A failed state needs a separate explanation and a recovery action where the user can act. Long custom labels truncate with an ellipsis so the badge stays within narrow containers.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `status` | `'ready' \| 'building' \| 'failed' \| 'queued'` | Required | Maps to success, active work, failure or a neutral pending state. |
| `children` | `ReactNode` | Status name | Short status text that replaces the default capitalized label. |
| `size` | `'small' \| 'medium'` | `'medium'` | 28 px or 24 px. Use `small` in dense rows. |
| `quiet` | `boolean` | `false` | Drops the pill and colors only the symbol, for lists that repeat a status on every row. |

## Keyboard and accessibility

Badges are noninteractive and are not focus stops. Every state pairs a distinct symbol with visible text so color is never the sole indicator; the icon wrapper is marked `aria-hidden` so screen readers announce only the label. Wrap a changing badge in a live region if users need an announcement when the status updates.

## Motion

Badges render still on mount and stay still at rest, including the Building ring. When `status` changes while mounted, the new symbol resolves from blur and pops once while the replacement label sharpens over 120 ms. Hovering briefly accents the icon. Reduced motion shows the final symbol and label immediately.

## Related

[Progress](/components/progress) · [Toast](/components/toast) · [Notification list](/components/notification-list)
