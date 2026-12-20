# Skeleton

Reserve room for incoming content while a request runs.

## Usage

```tsx
import { useState } from 'react'
import { Button, Skeleton } from '@desolium/iris'

export function Example() {
  const [loading, setLoading] = useState(true)
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Skeleton loading={loading} avatar label="Loading designer profile">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 40 }}>
          <span
            aria-hidden
            style={{
              display: 'grid',
              placeItems: 'center',
              width: 40,
              height: 40,
              borderRadius: '50%',
              flex: 'none',
              border: '1px solid var(--iris-edge)',
              background: 'var(--iris-raised)',
              fontSize: 12,
              fontWeight: 560,
            }}
          >
            MC
          </span>
          <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
            <strong style={{ fontWeight: 550, fontSize: 14, lineHeight: '20px' }}>Mae Chen</strong>
            <span className="ir-muted" style={{ fontSize: 13, lineHeight: '18px' }}>
              Design systems · Studio
            </span>
          </div>
        </div>
      </Skeleton>
      <Button onClick={() => setLoading(!loading)}>
        {loading ? 'Show profile' : 'Show placeholder'}
      </Button>
    </div>
  )
}
```

Match `avatar` and `lines` to the real content height so swapping from placeholder to loaded view avoids layout jump.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `loading` | `boolean` | Required | Shows placeholder shapes when true, or renders `children` when false. |
| `children` | `ReactNode` | Required | Content shown once loading finishes. |
| `avatar` | `boolean` | `false` | Reserves a 40 px circular portrait beside the text lines. |
| `lines` | `number` | `2` | Placeholder line count (clamped to 1–12; non-finite values default to 2). |
| `label` | `string` | `'Loading'` | Screen-reader status message announced while loading. |

## Keyboard and accessibility

The wrapper sets `aria-busy` to match `loading`. While loading, a `role="status"` region announces `label` for screen readers and marks the placeholder bars `aria-hidden`. In forced-colors mode, each bar gains a visible hairline border so the placeholder remains legible without gradients.

## Motion

Placeholder bars stay completely still with no shimmer or looping animation, and content mounted with `loading` set to `false` appears immediately without animating. When `loading` changes from `true` to `false`, the placeholder bars dissolve softly out over 200 ms while the incoming content resolves in place from 6 px of blur over 260 ms—or fades cleanly without blur when it contains an `<input>` or `<textarea>`, keeping editable fields sharp. Reduced motion swaps states immediately.

## Related

[Progress](/components/progress) · [Callout](/components/callout) · [Empty state](/components/empty-state)
