# Annotator

Mark up an image with boxes, arrows and solid opaque cover blocks using normalized coordinates.

## Usage

```tsx
import { Annotator, type Annotation } from '@desolium/iris'

const screenshot =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320">' +
      '<rect width="640" height="320" fill="#e6e6ea"/>' +
      '<rect x="14" y="14" width="612" height="292" rx="10" fill="#f7f7f9" stroke="#c5c5cc" stroke-width="2"/>' +
      '<rect x="14" y="14" width="612" height="34" rx="10" fill="#dcdce1"/>' +
      '<rect x="14" y="38" width="612" height="10" fill="#dcdce1"/>' +
      '<circle cx="34" cy="31" r="4.5" fill="#a2a2ac"/><circle cx="50" cy="31" r="4.5" fill="#a2a2ac"/><circle cx="66" cy="31" r="4.5" fill="#a2a2ac"/>' +
      '<rect x="14" y="48" width="154" height="258" fill="#ededf1"/>' +
      '<rect x="30" y="68" width="104" height="12" rx="4" fill="#b4b4be"/>' +
      '<rect x="30" y="94" width="120" height="24" rx="6" fill="#d4d4dc"/>' +
      '<rect x="30" y="130" width="96" height="11" rx="4" fill="#c5c5ce"/>' +
      '<rect x="30" y="152" width="110" height="11" rx="4" fill="#c5c5ce"/>' +
      '<rect x="192" y="66" width="146" height="16" rx="5" fill="#6b6b76"/>' +
      '<rect x="192" y="96" width="406" height="86" rx="8" fill="#ececf0" stroke="#d0d0d7" stroke-width="1.5"/>' +
      '<rect x="212" y="116" width="144" height="13" rx="4" fill="#82828e"/>' +
      '<rect x="212" y="140" width="236" height="10" rx="3" fill="#b8b8c2"/>' +
      '<rect x="514" y="124" width="64" height="28" rx="6" fill="#52525b"/>' +
      '<rect x="192" y="200" width="406" height="84" rx="8" fill="#ececf0" stroke="#d0d0d7" stroke-width="1.5"/>' +
      '<rect x="212" y="220" width="112" height="11" rx="3" fill="#82828e"/>' +
      '<rect x="212" y="242" width="204" height="22" rx="4" fill="#c7c7d0"/>' +
      '<rect x="514" y="238" width="64" height="26" rx="6" fill="#d4d4dc"/>' +
      '</svg>'
  )

const initialMarks: Annotation[] = [
  { id: 'focus', type: 'box', x: 0.29, y: 0.28, width: 0.65, height: 0.3 },
  { id: 'pointer', type: 'arrow', x: 0.78, y: 0.76, width: 0.08, height: -0.27 },
  { id: 'secret', type: 'redact', x: 0.32, y: 0.74, width: 0.34, height: 0.1 },
]

export function Example() {
  return (
    <Annotator
      label="Screenshot markup"
      src={screenshot}
      alt="Workspace settings window"
      defaultValue={initialMarks}
    />
  )
}
```

The Cover tool hides an area with a solid opaque block and never uses a blur. The original image is unchanged until the consuming application flattens or exports the annotations onto a new file.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the annotator group and toolbar. |
| `src` | `string` | Required | Source URL or data URI of the image being annotated. |
| `alt` | `string` | Required | Accessible description of the image; also shown calmly if the image fails to load. |
| `value` | `Annotation[]` | — | Controlled list of `{ id, type: 'box' \| 'arrow' \| 'redact', x, y, width, height }` marks in `0..1` image coordinates. Arrows run from `(x, y)` to `(x + width, y + height)` and may carry negative `width` or `height`. |
| `defaultValue` | `Annotation[]` | `[]` | Initial uncontrolled annotations. |
| `onValueChange` | `(value: Annotation[]) => void` | — | Called whenever annotations are added, moved, resized, deleted, undone or redone. |
| `disabled` | `boolean` | `false` | Disables all tools, history actions, drawing, moving and resizing. |

## Keyboard and accessibility

All toolbar tools (`Select`, `Box`, `Arrow`, `Cover`) and actions (`Undo`, `Redo`, `Delete`) are native buttons with explicit accessible names and `aria-pressed` on the active tool. Pressing Enter on the Box, Arrow or Cover button selects the tool, inserts a centered mark of that type and moves focus to it. Tab reaches every mark in order; each mark announces its type, position and dimensions and links to hidden keyboard instructions. When a mark is focused, arrow keys move it by 1% (or 10% with Shift), Alt with arrow keys resizes it (or moves an arrow's tip), Delete or Backspace removes it and moves focus to an adjacent mark or the toolbar, and Escape clears the selection. Ctrl+Z / Cmd+Z and Ctrl+Shift+Z / Cmd+Shift+Z trigger Undo and Redo while focus is inside the annotator. Every mark uses a double edge so boxes, arrows and opaque cover blocks remain legible on both dark and light screenshots.

## Motion

Drawing, moving and resizing marks use native pointer capture and track the pointer directly on every frame with no transition while clamping strictly inside the image bounds. Focusing a mark or dragging raises a subtle misty halo along the stage border. Reduced motion disables border and toolbar contact transitions while preserving immediate pointer tracking and keyboard editing.

## Related

[Media viewer](/components/media-viewer) · [Comparison](/components/comparison)
