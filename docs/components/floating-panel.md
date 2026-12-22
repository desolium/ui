# Floating panel

Float a draggable, collapsible non-modal utility palette clamped inside the viewport or a container.

## Usage

```tsx
import { useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button, FloatingPanel, Slider, Switch, type FloatingPanelPosition } from '@desolium/iris'

export function Example() {
  const [open, setOpen] = useState(true)
  const [position, setPosition] = useState<FloatingPanelPosition>({ x: 16, y: 16 })
  const [opacity, setOpacity] = useState(84)
  const [snapGrid, setSnapGrid] = useState(true)
  const reopenRef = useRef<HTMLButtonElement>(null)

  return (
    <div
      className="iris"
      style={{
        position: 'relative',
        width: '100%',
        height: 256,
        borderRadius: 'var(--iris-surface)',
        border: '1px solid var(--iris-edge)',
        background:
          'radial-gradient(circle at 1px 1px, var(--iris-line) 1px, transparent 0) 0 0 / 16px 16px, var(--iris-panel)',
        overflow: 'hidden',
      }}
    >
      <div
        className="ir-row"
        style={{
          position: 'absolute',
          insetInline: 12,
          bottom: 10,
          width: 'auto',
          pointerEvents: 'none',
        }}
      >
        <span className="ir-muted" style={{ fontSize: 12 }}>
          Drag title bar or focus it and use Arrow keys
        </span>
        <span className="ir-value">
          {position.x}, {position.y}
        </span>
      </div>

      {!open && (
        <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
          <Button ref={reopenRef} size="small" onClick={() => setOpen(true)}>
            <SlidersHorizontal size={14} />
            Open inspector
          </Button>
        </div>
      )}

      <FloatingPanel
        contained
        title="Inspector"
        icon={<SlidersHorizontal size={14} />}
        width={244}
        open={open}
        onOpenChange={setOpen}
        position={position}
        onPositionChange={setPosition}
        returnFocus={reopenRef}
      >
        <div className="ir-stack" style={{ gap: 14 }}>
          <Slider label="Opacity" value={opacity} onValueChange={setOpacity} unit="%" />
          <Switch label="Snap to grid" checked={snapGrid} onCheckedChange={setSnapGrid} />
        </div>
      </FloatingPanel>
    </div>
  )
}
```

Pass `contained` when the palette should stay bounded inside a canvas or preview frame (`position: relative`) instead of floating fixed over the entire viewport.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Visible title in the drag bar and accessible name for the panel region. |
| `children` | `ReactNode` | Required | Body content rendered inside the collapsible surface. |
| `icon` | `ReactNode` | — | Optional icon rendered before the title in the header. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | `true` | Initial visibility when uncontrolled. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when the panel opens or closes. |
| `position` | `FloatingPanelPosition` | — | Controlled `{ x, y }` pixel offset from the top-left of its bounds. |
| `defaultPosition` | `FloatingPanelPosition` | `{ x: 16, y: 16 }` | Initial `{ x, y }` offset when uncontrolled. |
| `onPositionChange` | `(position: FloatingPanelPosition) => void` | — | Called as the panel is dragged or nudged with the keyboard. |
| `collapsed` | `boolean` | — | Controlled collapsed state showing only the title bar. |
| `defaultCollapsed` | `boolean` | `false` | Initial collapsed state when uncontrolled. |
| `onCollapsedChange` | `(collapsed: boolean) => void` | — | Called when collapsed state changes. |
| `collapsible` | `boolean` | `true` | Shows the collapse button and lets double-clicking the title bar fold the body. |
| `closable` | `boolean` | `true` | Shows the close button and allows Escape inside the panel to dismiss it. |
| `contained` | `boolean` | `false` | Positions the panel inside its nearest positioned parent rather than fixed to the viewport. |
| `width` | `number \| string` | `280` | Panel width in pixels or any CSS length, always clamped inside the available bounds. |
| `margin` | `number` | `12` | Minimum inset in pixels maintained from viewport or container edges. |
| `actions` | `ReactNode` | — | Optional extra controls placed in the title bar before collapse and close. |
| `returnFocus` | `RefObject<HTMLElement \| null>` | — | Element focused when closing the panel from inside. |

## Keyboard and accessibility

Renders as a non-modal named `<section>` region so the underlying workspace stays interactive and focus is never trapped. Tab reaches the title bar drag handle, header controls and body inputs in reading order. With the drag handle focused, Arrow keys nudge the panel by 4 px (or 16 px while holding Shift), and Home and End jump to the top-left and bottom-right corners of its bounds. Collapsing marks the hidden body `inert` so focus never lands on folded controls and updates `aria-expanded` on the toggle button. Pressing Escape while dragging cancels the move back to its starting position; otherwise Escape clears a nonempty nested search field first or closes the panel when `closable` is true, restoring focus to `returnFocus` or the prior control.

## Motion

Opening resolves 6 px of blur over 220 ms and finishes immediately on direct input; closing fades over 120 ms while making the panel inert right away. Pointer dragging tracks the cursor 1:1 with zero blur, clamped continuously to container or viewport bounds, and holds text selection until release. Folding smoothly collapses the body grid over 200 ms and rotates the chevron 180 degrees while re-clamping position if expanding near an edge. Keyboard nudges against an edge give a single 3 px wall lean. Reduced motion disables blur, fades and folding transitions.

## Related

[Sheet](/components/sheet) · [Selection bar](/components/selection-bar) · [Popover](/components/popover)
