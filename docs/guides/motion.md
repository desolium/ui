# Motion

Keep the interface steady until something changes. When a control changes state, soften the part that moves and bring the result into focus.

## Three behaviors

| Behavior | Where | What moves |
| --- | --- | --- |
| Still | Forms, menus, tables and the component library | Nothing at rest. The control responds as soon as someone presses it. |
| Drift | An active media or artwork preview | A single mist layer moves slowly behind the subject. Keep the controls and caption fixed. |
| Orbit | A milestone such as a finished export | A small point traces one orbit in six seconds, then stops. |

Use Still on a page with many previews. In a focused preview, the Drift study takes 18 seconds for a full cycle. Pause it when the preview is inactive or out of view. A brief confirmation such as copying an import needs only a label change. Save Orbit for an outcome worth calling out.

## Blur and timing

Blur identifies the layer that changed. Keep nearby content, editable text and the focus edge sharp.

| Action | Layer | Transition |
| --- | --- | --- |
| Press a button | Surface, label and icon | Compress to 97% and blur by 1.8 px over 24 ms. Hold until release, then sharpen over 120 ms with a short fast-attack spring. |
| Navigate or switch views | Incoming content | Fade from transparent to opaque and sharpen from 10 px of blur in 120 ms. Keep shared navigation steady. |
| Replace a label or icon | Incoming content | Resolve from 3 px to zero blur over 120 ms with up to 3 px of travel. |
| Change a segment | Moving selection beneath the labels | Slide to the new position over 150 ms. Resolve 1.4 px of blur during travel. |
| Open a menu or popover | Floating surface | Resolve from 4 px to zero blur over 150 ms as the surface expands from its anchor. |
| Show a toast | Notification | Rise 6 px and resolve 4 px of blur over 150 ms. |
| Close a panel | Departing surface | Fade over 120–140 ms. Make the next action available immediately. |
| Drag, scrub or type | Thumb, value or text | Follow input immediately. Keep these layers sharp in every frame. |

The library gallery is too tall to blur without dropping frames, so a category change only fades it in.

Use `--iris-press-blur` while a button is held. Give even a quick tap 56 ms of feedback. Let the button spring back with `--iris-rebound`. Keep the pointer target and focus edge in place.

Pair press blur with a small scale down on the same layer. Compress the label or icon inside a tab, menu item or field so the target stays in place. For a field or a slider, use `--iris-contact` on the icon or the highlight behind the grip. Let it clear while the user types or drags.

The navigation and category highlights follow a damped spring. A reversal keeps the current speed and changes the destination. The faster the highlight travels, the more its edges soften, up to 1.75 px. The labels stay centered. Resizing a window or enabling reduced motion places the highlight directly under the selection.

Use `--iris-fast` for a replacement, `--iris-move` for selection and `--iris-enter` for entry. Pair them with `--iris-ease` for a smooth stop or `--iris-spring` for a small rebound. Remove the filter at rest. Avoid replaying entry on unrelated renders.

A control should feel as if it was already waiting. Hover and press arrive within 24 ms through `--iris-contact-time`, and the return takes `--iris-fast`. A mark that only reports a position, such as the current page in [Pagination](/components/pagination), changes place in a single frame.

## Answers

A control answers when it refuses, reaches an end or accepts something. Type past the limit of a [text field](/components/text-field) and the field gives a short shiver while its counter gains weight. Each answer happens once, right after the action that caused it.

| Moment | Answer |
| --- | --- |
| A value is refused | The whole field shifts by up to 3 px for 220 ms. The text stays sharp. |
| A value or a drag reaches its end | The track or the field leans 3 px toward the wall and settles in 180 ms. The thumb stays under the pointer. |
| A small part changes | The counter, check or star grows by 16% and settles in 200 ms. |
| A surface accepts something | Mist gathers around it and clears in 320 ms. |

Apply the input first and answer afterwards. Pushing against the same end again stays quiet until the value has moved away. State the same fact without motion: a hint, a stronger counter or a single announcement. Avoid an answer on mount or when the application sets the value.

## A changing label

A successful action can change Save to Saved without resizing the button. Give the label enough room for either word. Change the key on the inner span when the result changes. The button keeps its focus and the kit's `ir-change` class animates only the replacement.

```tsx
import { useState } from 'react'
import { Button } from '@desolium/iris'

export function SaveDraft({ save }: { save: () => Promise<void> }) {
  const [phase, setPhase] = useState<'Save' | 'Saving' | 'Saved' | 'Retry'>('Save')

  async function submit() {
    setPhase('Saving')
    try {
      await save()
      setPhase('Saved')
    } catch {
      setPhase('Retry')
    }
  }

  return (
    <Button
      variant="primary"
      style={{ minWidth: 116 }}
      loading={phase === 'Saving'}
      onClick={submit}
      aria-live="polite"
    >
      <span key={phase} className="ir-change">{phase}</span>
    </Button>
  )
}
```

## Continuous input

Move the thumb and readout together on each input event. Defer expensive work such as generating a thumbnail until the value settles. Keep the surrounding page out of the slider's render path. If typing or dragging starts as a panel opens, finish the entrance immediately.

During a build, the ticks and number in [Progress](/components/progress) reflect measured work. When the phase changes from Compiling to Bundling, resolve the new label once. Updating the percentage should never restart that transition.

## Mist and rendering

Build the soft edge of a mist layer with a low-contrast radial gradient or a pre-rendered texture. Place it behind the subject, clear of text. To animate it, move the prepared layer with a transform. Keep the page backdrop flat. A full-window blur, live noise filter or repeatedly repainted shadow can make a drag expensive.

## Reduced motion

Honor the system preference and an explicit choice in the application. Set `data-motion="reduced"` on the document element for an in-app opt-out. This also covers menus rendered outside the main application tree. Skip drift, orbit, travel, animated blur and scaling. Keep the chosen value, visible focus and completion message.

## Check the result

1. Switch from List to Board to Grid quickly. The highlight should settle under Grid with no delayed move back to Board.
2. Open a command menu and type immediately. Check that the first character appears and the field is sharp.
3. Change a label twice. Check that only its contents soften, its outer width stays fixed and focus remains visible.
4. Drag a slider to both ends and reverse direction. Check the value against the thumb on the same frame.
5. Repeat in reduced motion. The same state changes should finish without travel or blur.
6. In a production build, check Chromium and WebKit. After a gallery settles, check for idle animations and repeated paints. A spinner should run only while work is pending.
