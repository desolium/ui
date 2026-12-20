# Alert dialog

Request an explicit decision before a destructive or irreversible action.

## Usage

```tsx
import { useState } from 'react'
import { RotateCcw, Trash2 } from 'lucide-react'
import { AlertDialog, Button } from '@desolium/iris'

export function Example() {
  const [removed, setRemoved] = useState(false)
  return (
    <div
      className="iris"
      style={{ display: 'grid', justifyItems: 'center', gap: 8, paddingTop: 28 }}
    >
      {removed ? (
        <Button onClick={() => setRemoved(false)}>
          <RotateCcw size={15} />
          Restore draft
        </Button>
      ) : (
        <AlertDialog
          trigger={
            <Button>
              <Trash2 size={15} />
              Discard draft
            </Button>
          }
          title="Discard draft?"
          description="Your unsaved edits will be lost."
          confirmLabel="Discard"
          onConfirm={() => setRemoved(true)}
        />
      )}
      <div
        className="ir-muted"
        role="status"
        style={{ display: 'flex', minHeight: 20, fontSize: 13 }}
      >
        {removed && (
          <span className="ir-change">Draft discarded</span>
        )}
      </div>
    </div>
  )
}
```

Use an alert dialog only when the action cannot be undone easily. Name the confirm button after the consequence rather than a generic OK.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible heading naming the decision. |
| `description` | `string` | Required | Explains the consequence on entry. |
| `confirmLabel` | `string` | Required | Label on the confirmation action. |
| `onConfirm` | `() => void` | Required | Runs only when the user confirms. |
| `cancelLabel` | `string` | Cancel | Label on the safe dismissal button. |
| `danger` | `boolean` | `false` | Colors the confirm button for an action that destroys something. |
| `trigger` | `ReactElement` | — | Button that opens the dialog. Optional for controlled use. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Reports visibility changes. |

## Keyboard and accessibility

Focus enters on the cancel button as the safe exit and stays trapped inside the alert dialog. Tab moves between Cancel and the confirm action. Escape dismisses the dialog without calling `onConfirm` and returns focus to the trigger unless focus has already moved elsewhere. Clicking the backdrop does not dismiss an alert dialog.

## Motion

The decision panel rises 10 px and resolves 6 px of blur over 220 ms over a dimmed backdrop. Pressing or typing inside finishes the entrance immediately. On dismissal, focus releases right away while the backdrop fades over 140 ms. Reduced motion removes travel, blur and fading.

## Related

[Dialog](/components/dialog) · [Drawer](/components/drawer)
