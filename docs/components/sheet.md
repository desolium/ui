# Sheet

Present contextual content in a bottom sheet that drags across snap detents and swipes down to dismiss.

## Usage

```tsx
import { useState } from 'react'
import { PanelBottomOpen } from 'lucide-react'
import { Button, Sheet, Slider, Switch } from '@desolium/iris'

const detents = [0.4, 0.72, 0.92] as const

export function Example() {
  const [open, setOpen] = useState(false)
  const [snapIndex, setSnapIndex] = useState(0)
  const [sourceMaps, setSourceMaps] = useState(true)
  const [minify, setMinify] = useState(true)
  const [compression, setCompression] = useState(72)

  const heightLabel = `${Math.round(detents[snapIndex] * 100)}%`

  return (
    <div style={{ display: 'grid', placeItems: 'center' }}>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        snapPoints={detents}
        snapIndex={snapIndex}
        onSnapIndexChange={setSnapIndex}
        trigger={
          <Button>
            <PanelBottomOpen size={16} />
            Export sheet
          </Button>
        }
        title="Export bundle"
        description="Drag the top handle or press Arrow keys to switch sheet heights."
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Export build
            </Button>
          </>
        }
      >
        <div className="ir-stack" style={{ gap: 16 }}>
          <div className="ir-row">
            <span className="ir-muted" style={{ fontSize: 13 }}>
              Active detent
            </span>
            <span className="ir-value">
              {heightLabel} ({snapIndex + 1}/{detents.length})
            </span>
          </div>
          <Switch label="Include source maps" checked={sourceMaps} onCheckedChange={setSourceMaps} />
          <Switch label="Minify bundle" checked={minify} onCheckedChange={setMinify} />
          <Slider
            label="Compression"
            value={compression}
            onValueChange={setCompression}
            unit="%"
          />
        </div>
      </Sheet>
    </div>
  )
}
```

Use `Sheet` for bottom-anchored workflows and mobile-friendly inspectors that benefit from progressive heights. For full-height side panels, use [Drawer](/components/drawer).

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible heading for the sheet. |
| `children` | `ReactNode` | Required | Scrollable body content inside the sheet. |
| `description` | `string` | — | Optional supporting text announced on entry. |
| `trigger` | `ReactElement` | — | Control that opens the sheet. Optional for controlled use. |
| `open` | `boolean` | — | Controlled open state. |
| `defaultOpen` | `boolean` | `false` | Initial open state when uncontrolled. |
| `onOpenChange` | `(open: boolean) => void` | — | Reports open and dismiss changes. |
| `snapPoints` | `readonly number[]` | `[0.4, 0.72, 0.92]` | Viewport height fractions between `0.15` and `0.96` that the sheet snaps to. |
| `snapIndex` | `number` | — | Controlled zero-based index into `snapPoints`. |
| `defaultSnapIndex` | `number` | `0` | Initial snap index when uncontrolled; re-applied when the sheet re-opens. |
| `onSnapIndexChange` | `(index: number) => void` | — | Called when the active snap point changes. |
| `dismissible` | `boolean` | `true` | Allows swiping down past the lowest detent or clicking the backdrop to close. |
| `footer` | `ReactNode` | — | Optional actions pinned below the scrolling body. |

## Keyboard and accessibility

Built on Radix Dialog, the sheet traps focus on open and returns focus to its trigger on close unless focus has already moved elsewhere. When multiple `snapPoints` are configured, the top grab handle exposes `role="slider"` with `aria-orientation="vertical"` and announces the current height percentage and detent index. ArrowUp and ArrowDown (or PageUp and PageDown) step between detents, Home and End jump to the lowest and highest detents, and Enter or Space cycles to the next detent. Escape clears a nonempty nested search field first and otherwise dismisses the sheet, alongside the close button.

## Motion

On open, the sheet rises 36 px from the bottom edge and resolves 6 px of blur over 220 ms; direct pointer or keyboard input finishes entry immediately. Dragging the grab handle or header tracks the pointer 1:1 with zero blur and zero transition lag, gently dimming the backdrop when pulled below the lowest detent. Releasing settles smoothly to the nearest velocity-projected detent over 200 ms, or dismisses on a deliberate downward pull or flick. Under reduced motion, entry, dismissal and detent snapping complete in a single frame with no blur or travel.

## Related

[Drawer](/components/drawer) · [Dialog](/components/dialog) · [Floating panel](/components/floating-panel)
