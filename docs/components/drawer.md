# Drawer

Open contextual settings along the edge of the viewport.

## Usage

```tsx
import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button, Drawer, Switch } from '@desolium/iris'

export function Example() {
  const [guides, setGuides] = useState(true)
  const [pixelGrid, setPixelGrid] = useState(false)
  return (
    <div style={{ display: 'grid', placeItems: 'center' }}>
      <Drawer
        trigger={
          <Button>
            <SlidersHorizontal size={16} />
            View settings
          </Button>
        }
        title="View settings"
        description="Choose what appears on the canvas."
      >
        <div className="ir-group">
          <Switch label="Show guides" checked={guides} onCheckedChange={setGuides} />
          <Switch label="Pixel grid" checked={pixelGrid} onCheckedChange={setPixelGrid} />
        </div>
      </Drawer>
    </div>
  )
}
```

Use a drawer for secondary inspectors or settings that need full viewport height while keeping the canvas context behind the dim backdrop.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible heading for the drawer. |
| `description` | `string` | — | Explains the controls inside the drawer. Leave it out when the title says enough. |
| `children` | `ReactNode` | Required | Content rendered inside the surface. |
| `trigger` | `ReactElement` | — | Button that opens the drawer. Optional for controlled use. |
| `side` | `'left' \| 'right'` | right | Viewport edge the drawer anchors to. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Reports visibility changes. |

## Keyboard and accessibility

Focus moves into the drawer on open and stays trapped inside until dismissal. If focus is inside a nonempty nested search field, Escape clears that field first; otherwise Escape and the close button dismiss the drawer. Focus returns to the opener unless focus has already moved to another control.

## Motion

The panel slides 32 px inward from the chosen edge and resolves 6 px of blur over 220 ms while keeping a 16 px margin from every viewport edge. Direct input inside finishes the entrance immediately. On close, focus returns right away while the backdrop fades over 140 ms. Reduced motion removes travel, blur and fading.

## Related

[Dialog](/components/dialog) · [Popover](/components/popover)
