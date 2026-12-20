# Inline edit

Edit a title or value in place without shifting the surrounding layout.

## Usage

```tsx
import { useState } from 'react'
import { InlineEdit } from '@desolium/iris'

export function Example() {
  const [title, setTitle] = useState('Orbit Studio')
  return (
    <div className="iris" style={{ display: 'grid', gap: 4, width: '100%' }}>
      <InlineEdit
        label="Project title"
        value={title}
        onValueChange={setTitle}
        placeholder="Untitled project"
        maxLength={40}
        validate={(value) => (!value.trim() ? 'Enter a project title.' : undefined)}
      />
      <span className="ir-muted" style={{ fontSize: 13, lineHeight: '18px', paddingInline: 13 }}>
        Updated 2m ago · 14 assets
      </span>
    </div>
  )
}
```

Use inline edit for headings, titles and labels that stay readable at rest and change directly where they sit. Pass `validate` when an empty or malformed value should block saving.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for both the read button and the text input. |
| `value` | `string` | — | Controlled committed value. |
| `defaultValue` | `string` | `''` | Initial value in uncontrolled mode. |
| `onValueChange` | `(value: string) => void` | — | Fires only when a valid edit is committed. |
| `placeholder` | `string` | `'Enter value…'` | Shown in muted text when the value is empty. |
| `validate` | `(value: string) => string \| undefined` | — | Returns an error message to block saving on Enter or restore the previous value on blur. |
| `maxLength` | `number` | — | Maximum number of characters accepted by the input. |
| `disabled` | `boolean` | `false` | Keeps the value read-only and hides the edit cue. |

## Keyboard and accessibility

Click the text or press Enter or Space on the button to open the field with the current text selected. Press Enter to save or Escape to cancel; both return focus to the text button, and Escape stops propagation so it will not dismiss a surrounding dialog. Blurring the field saves a valid draft or discards an invalid draft and restores the committed value without pulling focus back. Active IME composition ignores Enter and Escape until composition completes. Saving a changed value politely announces the save, validation errors appear in an alert below the input via `aria-describedby` and `aria-invalid`, and attempting to type or paste past `maxLength` shows and politely announces the character limit once per collision until the value shortens or editing ends. A pencil icon appears on hover and keyboard focus, and remains visible on touch devices.

## Motion

Both the button and the input share the same 40 px height, padding and typography so entering and leaving edit mode never shifts adjacent content. Pressing the read button briefly softens its label and pencil inside a fixed target, and the pencil fades in on hover or focus. Typing and the caret stay sharp in every frame. Saving a changed value gathers a soft mist glow around the restored button, an invalid Enter commit refuses with a short sideways shiver, and trying to insert past `maxLength` shivers the input while mist gathers around it and stays thicker while `data-limit` is set. Reduced motion disables the press softening, hover transitions, glow, shiver and note entrance while keeping the saved value, error alert and limit notice.

## Related

[Text field](/components/text-field) · [Text area](/components/text-area)
