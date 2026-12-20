# Mention input

Compose single-line or multiline text with live `@` and `#` trigger suggestions and highlighted mentions.

## Usage

```tsx
import { useState } from 'react'
import { Hash, User } from 'lucide-react'
import { MentionInput, type MentionOption, type MentionSelection } from '@desolium/iris'

const suggestions: MentionOption[] = [
  { id: 'u1', label: 'Maya Lin', value: 'maya', detail: 'Design lead', trigger: '@', icon: <User size={15} /> },
  { id: 'u2', label: 'Devon Park', value: 'devon', detail: 'Systems', trigger: '@', icon: <User size={15} /> },
  { id: 'u3', label: 'Sora Takahashi', value: 'sora', detail: 'Audio DSP', trigger: '@', icon: <User size={15} /> },
  { id: 'c1', label: 'release-2.4', value: 'release-2.4', detail: 'Milestone', trigger: '#', icon: <Hash size={15} /> },
  { id: 'c2', label: 'motion-audit', value: 'motion-audit', detail: 'Channel', trigger: '#', icon: <Hash size={15} /> },
]

export function Example() {
  const [text, setText] = useState('Looping in @maya on #release-2.4 before we cut the build.')
  const [lastPick, setLastPick] = useState<MentionSelection | null>(null)

  return (
    <div className="iris" style={{ display: 'grid', gap: 12, width: '100%' }}>
      <MentionInput
        label="Status update"
        multiline
        rows={3}
        options={suggestions}
        triggers={['@', '#']}
        value={text}
        onValueChange={setText}
        onMentionSelect={setLastPick}
        placeholder="Type @ for people or # for channels…"
        hint={
          lastPick
            ? `Last inserted ${lastPick.trigger}${lastPick.option.value ?? lastPick.option.label} (${lastPick.option.label}).`
            : 'Type @ or # anywhere after a space to open suggestions.'
        }
      />
    </div>
  )
}
```

`MentionInput` detects triggers only at the start of text or after whitespace and opening punctuation, so email addresses such as `maya@iris.dev` never trigger false menus.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Persistent label and accessible name for the input. |
| `options` | `readonly MentionOption[]` | Required | Suggestions with `id`, `label` and optional `value`, `trigger`, `detail`, `icon` and `disabled`. |
| `value` | `string` | — | Controlled text value. |
| `defaultValue` | `string` | `''` | Initial uncontrolled text value. |
| `onValueChange` | `(value: string) => void` | — | Called on every text edit and mention insertion. |
| `triggers` | `readonly string[]` | Inferred from `options` (`['@']`) | Single-character prefixes that open the suggestion popover. |
| `onMentionSelect` | `(selection: MentionSelection) => void` | — | Receives `{ option, trigger, start, end }` whenever a mention is picked. |
| `multiline` | `boolean` | `false` | Renders a resizable `<textarea>` instead of a single-line `<input>`. |
| `rows` | `number` | `3` | Initial row count when `multiline` is `true`. |
| `size` | `ControlSize` | `'medium'` | `'medium'` (40 px) or `'small'` (32 px) height in single-line mode. |
| `placeholder` | `string` | — | Empty-state placeholder text. |
| `hint` | `string` | — | Supporting text beneath the input. |
| `error` | `string` | — | Replaces the hint, switches the border to dashed and sets `aria-invalid`. |
| `id` | `string` | Generated | Explicit ID for the input, listbox and description note. |
| `name` | `string` | — | Form field name submitted with the input or textarea. |
| `disabled` | `boolean` | `false` | Blocks typing and prevents the suggestion popover from opening. |
| `readOnly` | `boolean` | `false` | Keeps text focusable and selectable without triggering suggestions or edits. |
| `className` | `string` | — | Additional class name on the outer wrapper. |

## Keyboard and accessibility

In single-line mode the input exposes `role="combobox"` with `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`; in `multiline` mode the `<textarea>` preserves its native `textbox` role with `aria-autocomplete="list"` and `aria-controls` while keeping keyboard focus inside the text field. While the suggestion popover is open, Up and Down arrows cycle through enabled matches, Enter or Tab inserts the highlighted mention followed by a space, and Escape dismisses the current trigger without closing an enclosing dialog. All key handlers ignore IME composition (`isComposing`) so multi-keystroke input finishes uninterrupted. Inserting a mention announces the chosen label once through a polite status region.

## Motion

Typed text, the native caret and inline monochrome mention highlights stay sharp on every frame with no blur or lag. Focus lights the field frame with a single edge and soft halo, and opening the suggestion menu resolves the floating panel from 6 px of blur over 220 ms while leaving typing completely responsive. Picking a mention gathers a quiet mist glow around the field, and a newly appearing `error` triggers a single horizontal refusal. Reduced motion skips menu blur, glow, refusal and option press compression while retaining highlight marks and announcements.

## Related

[Prompt composer](/components/prompt-composer) · [Combobox](/components/combobox) · [Text area](/components/text-area)
