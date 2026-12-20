# Tour

Introduce an interface one highlighted control at a time.

## Usage

```tsx
import { useRef, useState } from 'react'
import { Check, Download, Grid2x2, Layers } from 'lucide-react'
import { Button, Tour } from '@desolium/iris'

export function Example() {
  const [open, setOpen] = useState(false)
  const [snap, setSnap] = useState(true)
  const [outlines, setOutlines] = useState(false)
  const [exported, setExported] = useState(false)
  const gridRef = useRef<HTMLButtonElement>(null)
  const layersRef = useRef<HTMLButtonElement>(null)
  const exportRef = useRef<HTMLButtonElement>(null)

  return (
    <div className="iris ir-center" style={{ gap: 12 }}>
      <Button size="small" variant="primary" onClick={() => setOpen((v) => !v)}>
        Start tour
      </Button>
      <div className="ir-strip" style={{ marginInline: 0 }}>
        <Button
          ref={gridRef}
          size="icon"
          variant="ghost"
          aria-label="Snap to grid"
          aria-pressed={snap}
          style={{ width: 32, height: 32 }}
          onClick={() => setSnap((v) => !v)}
        >
          <Grid2x2 size={15} />
        </Button>
        <Button
          ref={layersRef}
          size="icon"
          variant="ghost"
          aria-label="Toggle outlines"
          aria-pressed={outlines}
          style={{ width: 32, height: 32 }}
          onClick={() => setOutlines((v) => !v)}
        >
          <Layers size={15} />
        </Button>
        <Button
          ref={exportRef}
          size="icon"
          variant="ghost"
          aria-label="Export frame"
          aria-pressed={exported}
          style={{ width: 32, height: 32 }}
          onClick={() => setExported((v) => !v)}
        >
          {exported ? <Check size={15} /> : <Download size={15} />}
        </Button>
      </div>
      <Tour
        label="Canvas tools tour"
        open={open}
        onOpenChange={setOpen}
        steps={[
          {
            target: gridRef,
            title: 'Snap to grid',
            content: 'Align moved frames to the four-pixel grid.',
            side: 'bottom',
          },
          {
            target: layersRef,
            title: 'Layer outlines',
            content: 'Inspect stacked groups without hiding artwork.',
            side: 'bottom',
          },
          {
            target: exportRef,
            title: 'Quick export',
            content: 'Package the current frame with your saved preset.',
            side: 'bottom',
          },
        ]}
      />
    </div>
  )
}
```

Pass refs to the controls you want to highlight. Any step whose target is unmounted or hidden is skipped automatically without error. Keep descriptions short so the card stays beside its target on narrow screens.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the tour dialog. |
| `steps` | `readonly TourStep[]` | Required | Ordered stops with `target` ref, `title`, `content` and optional `side`. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Reports visibility changes. |
| `step` | `number` | — | Controlled zero-based step index. |
| `defaultStep` | `number` | 0 | Initial step index in uncontrolled mode. |
| `onStepChange` | `(step: number) => void` | — | Reports step index changes. |
| `onFinish` | `() => void` | — | Called when Done is activated on the final step. |

## Keyboard and accessibility

Opening moves focus into the card onto the primary action button. Left and Right arrows step backward and forward (reversing in RTL), while Tab moves among Skip, Back and Next or Done. Escape or Skip closes the tour and returns focus to the control that opened it unless focus has already moved elsewhere. The step counter announces progress politely.

## Motion

The highlight ring and anchored card enter over 220 ms (resolving immediately on direct input), and the ring glides between targets over 200 ms while incoming step text resolves over 120 ms. During scroll and resize, the ring and anchored card track the target directly with no transition lag. All observers and listeners are attached only while open and removed on close. Reduced motion removes travel, blur and fading.

## Related

[Popover](/components/popover) · [Steps](/components/steps)
