# Hold button

Confirm a consequential action by holding a button until it fills.

## Usage

```tsx
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { HoldButton } from '@desolium/iris'

export function Example() {
  const [cleared, setCleared] = useState(0)
  return (
    <div
      className="iris ir-stack"
      style={{ justifyItems: 'center', maxWidth: 260, marginInline: 'auto' }}
    >
      <HoldButton
        icon={<Trash2 size={16} />}
        doneLabel="Cleared"
        onConfirm={() => setCleared((count) => count + 1)}
      >
        Hold to clear cache
      </HoldButton>
      <span className="ir-value" aria-live="polite">
        {cleared
          ? `Cleared ${cleared} ${cleared === 1 ? 'time' : 'times'}`
          : 'Hold for 0.9 s to confirm'}
      </span>
    </div>
  )
}
```

Use a hold button for destructive or irreversible work that needs deliberate confirmation without leaving the current surface. Release early to cancel. Once a hold finishes, `onConfirm` fires once and the button briefly shows `doneLabel` before returning to rest.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `children` | `ReactNode` | Required | Action label rendered inside the button. |
| `onConfirm` | `() => void` | — | Runs once when a hold completes or a second assistive click confirms. |
| `duration` | `number` | 900 | Hold time in milliseconds before the action confirms. |
| `doneLabel` | `string` | Confirmed | Brief completion label shown with a check after confirming. |
| `icon` | `ReactNode` | — | Leading icon paired with the label. |
| `disabled` | `boolean` | false | Blocks pointer, keyboard and assistive activation. |

## Keyboard and accessibility

Hold Space or Enter for the full duration to confirm, and release early or press Escape to cancel. Pointer leave, pointer cancel, blur and keyup all cancel an unfinished hold, and holding past completion never fires twice. A hidden description tells screen readers that holding is required, and a polite live region announces when a hold is released too early, canceled with Escape, armed or confirmed. A zero-detail click from assistive technology without a preceding key or pointer hold arms the button and asks for a second confirming activation.

## Motion

Initial contact briefly softens and compresses the surface and label while the target stays fixed. A contrasting monochrome fill sweeps across the button over `duration`, inverting the label along its edge, and retreats quickly on early release while the button gives a short horizontal shiver and strengthens its border briefly. Confirming gathers a monochrome halo around the button and pops the completion check once. Reduced motion keeps the full hold duration, the brief early-release border contrast and three discrete bottom segments with stepped progress text, without sweeping fill, shiver or halo animations.

## Related

[Button](/components/button) · [Alert dialog](/components/alert-dialog)
