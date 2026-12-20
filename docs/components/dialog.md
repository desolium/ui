# Dialog

Ask for a decision or a short edit in a focused panel.

## Usage

```tsx
import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Button, Dialog, TextField } from '@desolium/iris'

export function Example() {
  const [open, toggle] = useState(false)
  const [name, save] = useState('Studio')
  const [draft, edit] = useState(name)
  return (
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <Dialog
        trigger={
          <Button style={{ maxWidth: '100%' }}>
            <Pencil size={16} />
            <span key={name} className="ir-change">
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Rename {name}
              </span>
            </span>
          </Button>
        }
        title="Rename workspace"
        description="Choose a name for this preview."
        open={open}
        onOpenChange={(v) => {
          if (v) edit(name)
          toggle(v)
        }}
      >
        <form
          style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 24 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (draft.trim()) {
              save(draft.trim())
              toggle(false)
            }
          }}
        >
          <TextField
            label="Name"
            value={draft}
            maxLength={20}
            onChange={(e) => edit(e.target.value)}
          />
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
            }}
          >
            <Button onClick={() => toggle(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!draft.trim()}>
              Save
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
```

Explain the effect of the decision. Handle confirmation in your app and close only after success. For a brief nonblocking edit, use a popover.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible name for the dialog. |
| `description` | `string` | — | Context announced on entry. Leave it out when the title says enough. |
| `children` | `ReactNode` | Required | Content rendered inside the surface. |
| `trigger` | `ReactElement` | — | Button that opens the dialog. Optional for controlled use. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when visibility changes. |

## Keyboard and accessibility

Tab stays trapped inside the modal while open. If focus is in a nonempty nested search field, Escape clears that field first; otherwise Escape and the close button dismiss the dialog. Focus returns to the opener unless you have already focused another control. Text fields inside dialogs focus with a single soft contour halo rather than an inner outline. When opening programmatically, restore focus to a sensible element.

## Motion

The panel rises 10 px and resolves 6 px of blur over 220 ms. A press or keystroke finishes the entrance immediately so typing starts sharp. Closing releases focus right away while the backdrop fades over 140 ms. Reduced motion skips travel, blur and backdrop fading.

## Related

[Popover](/components/popover) · [Alert dialog](/components/alert-dialog)
