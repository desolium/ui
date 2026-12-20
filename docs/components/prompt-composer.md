# Prompt composer

Write a prompt, attach files, choose a model and send or stop a run.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { FileText, Image } from 'lucide-react'
import { PromptComposer, type PromptContextItem, type PromptModel } from '@desolium/iris'

const models: PromptModel[] = [
  { value: 'mini', label: 'Lumen Mini', description: 'Quick edits and short answers' },
  { value: 'pro', label: 'Lumen Pro', description: 'Balanced for daily work' },
  { value: 'max', label: 'Lumen Max', description: 'Long tasks and careful detail' },
]

let count = 0
function toItem(file: File): PromptContextItem {
  return {
    id: `file-${++count}`,
    label: file.name,
    icon: file.type.startsWith('image/') ? <Image size={13} /> : <FileText size={13} />,
  }
}

export function Example() {
  const [value, setValue] = useState('Soften the rim light')
  const [model, setModel] = useState('pro')
  const [context, setContext] = useState<PromptContextItem[]>([
    { id: 'frame', label: 'frame-04.png', icon: <Image size={13} /> },
  ])
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function send() {
    setBusy(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setBusy(false), 1600)
  }

  function stop() {
    window.clearTimeout(timer.current)
    setBusy(false)
  }

  return (
    <PromptComposer
      label="Prompt"
      value={value}
      onValueChange={setValue}
      placeholder="Describe an edit…"
      busy={busy}
      onSubmit={send}
      onStop={stop}
      context={context}
      onContextRemove={(id) => setContext((items) => items.filter((item) => item.id !== id))}
      onAttach={(files) => setContext((items) => [...items, ...files.map(toItem)])}
      models={models}
      model={model}
      onModelChange={setModel}
    />
  )
}
```

The composer hands over the files and your application decides what to keep, so a chip can show upload progress, a size or an error. Submitting in the example runs a timed busy state and clears the timer on stop or unmount.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the prompt field. |
| `value` | `string` | — | Controlled draft text. |
| `defaultValue` | `string` | `''` | Initial uncontrolled draft text. |
| `onValueChange` | `(value: string) => void` | — | Receives the next draft text as the user types or sends. |
| `onSubmit` | `(value: string) => void` | — | Called with the trimmed prompt when sent. |
| `placeholder` | `string` | `'Write a prompt…'` | Empty-state prompt shown inside the field. |
| `busy` | `boolean` | `false` | Switches the send control to Stop and blocks submission. |
| `onStop` | `() => void` | — | Called when Stop is activated while busy. |
| `context` | `readonly PromptContextItem[]` | — | Context chips rendered above the field, each with `id`, `label` and optional `icon` and `detail`. |
| `onContextRemove` | `(id: string) => void` | — | Shows a remove button on each chip and receives the removed chip ID. |
| `onAttach` | `(files: File[]) => void` | — | Shows the attach button and accepts several files from the picker, a drop or a paste. |
| `accept` | `string` | — | Extensions, media types or wildcards that can be attached. Others are skipped with a message. |
| `models` | `readonly PromptModel[]` | — | Shows the model menu. Each entry has `value`, `label` and optional `description` and `disabled`. |
| `model` | `string` | — | Controlled model value. |
| `defaultModel` | `string` | first model | Initial uncontrolled model. |
| `onModelChange` | `(model: string) => void` | — | Receives the chosen model value. |
| `tools` | `ReactNode` | — | Extra controls placed after the attach button. |
| `maxRows` | `number` | `5` | Maximum visible lines before the field scrolls internally. |
| `disabled` | `boolean` | `false` | Blocks editing, chip removal and submission. |

## Keyboard and accessibility

Press Enter to send a non-empty prompt and Shift+Enter to insert a newline. Enter never submits during IME composition, while busy or when the prompt contains only whitespace. Pressing Enter on an empty prompt announces "Write a prompt to send." once per collision via a polite status region, and sending or stopping announces the outcome. After sending or stopping, focus stays in the text field so typing can resume immediately. The attach button opens a picker that takes several files, and pasting a screenshot or dropping files on the composer does the same. Focus returns to the text after attaching and after choosing a model, while Escape in the model menu returns to its trigger. Each chip remove button is named after its chip; removing a chip moves focus to the next chip's remove button, or to the text field when the last chip is removed.

## Motion

The text field grows immediately with each line and keeps the caret and typed text sharp. Focus lights the composer frame with a single misty halo and soft top radial glow. A new chip gathers a brief glow as it arrives, and files held over the composer light it from below. Sending releases a soft mist glow from the send button while the sent text dissolves upward in a brief non-blocking layer so new typing begins right away; pressing Enter on an empty prompt gives the composer a quiet refusal shiver, and crossing `maxRows` nudges the frame downward once and adds a subtle divider above the toolbar. Reduced motion skips the glow, dissolve, shiver, nudge and icon transition while keeping the scroll divider and status announcements.

## Related

[Text area](/components/text-area) · [Command menu](/components/command-menu)
