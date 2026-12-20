# Markdown editor

Write Markdown with formatting buttons, keyboard shortcuts and list continuation, then check the rendered result in Preview.

## Usage

```tsx
import { useState, type ReactNode } from 'react'
import { MarkdownEditor } from '@desolium/iris'

const initialDraft = [
  '**Release 2.4** checklist:',
  '- Run `npm run check` before tagging',
  '- Verify keyboard focus on narrow screens',
].join('\n')

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={i}>{part.slice(1, -1)}</code>
    }
    return part
  })
}

function renderPreview(source: string): ReactNode {
  const blocks: ReactNode[] = []
  const lines = source.split('\n')
  let list: string[] = []

  const flushList = (key: number) => {
    if (!list.length) return
    blocks.push(
      <ul key={'list-' + key}>
        {list.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </ul>
    )
    list = []
  }

  lines.forEach((line, i) => {
    if (line.startsWith('- ')) {
      list.push(line.slice(2))
    } else {
      flushList(i)
      if (line.trim()) blocks.push(<p key={i}>{renderInline(line)}</p>)
    }
  })
  flushList(lines.length)
  return blocks.length ? blocks : null
}

export function Example() {
  const [value, setValue] = useState(initialDraft)

  return (
    <MarkdownEditor
      label="Release notes"
      value={value}
      onValueChange={setValue}
      renderPreview={renderPreview}
      minRows={4}
      maxLength={400}
    />
  )
}
```

Iris does not bundle a Markdown parser, so supply `renderPreview` using your application's sanitizer or React renderer. The example above renders bold text, inline code and bullet lists from React elements without injecting HTML strings.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Visible label associated with the text area and used to name the view tabs and preview. |
| `value` | `string` | — | Controlled Markdown text. |
| `defaultValue` | `string` | `''` | Initial uncontrolled Markdown text. |
| `onValueChange` | `(value: string) => void` | — | Called with the next Markdown text when typing, formatting or undoing. |
| `renderPreview` | `(value: string) => ReactNode` | Required | Renders the current text inside the Preview panel. Return empty or `null` to show the empty message. |
| `placeholder` | `string` | `'Write Markdown…'` | Empty-state prompt shown inside the text area. |
| `minRows` | `number` | `4` | Minimum visible rows for the text area and matching preview height. |
| `maxLength` | `number` | — | Maximum character count; displays a tabular counter and prevents formatting edits that exceed the limit. |
| `disabled` | `boolean` | `false` | Disables the tabs, formatting toolbar and text area. |
| `name` | `string` | — | Field name applied to the underlying text area for form submission across both tabs. |

## Keyboard and accessibility

Press Left and Right arrows on the Write and Preview tabs to switch modes; switching preserves the pane height, text selection and scroll position. The formatting toolbar is a single roving tab stop: Tab lands on one tool and Left, Right, Home and End move across Bold, Italic, Link, Code, List and Quote. Each tool wraps or unwraps the current selection while preserving native browser undo (Cmd+Z or Ctrl+Z). Inside the text area, press Cmd+B or Ctrl+B for bold, Cmd+I or Ctrl+I for italic and Cmd+K or Ctrl+K for a link. Pressing Enter on a non-empty list item continues the list with the next bullet, task box or number; pressing Enter on an empty list item clears the marker and ends the list. IME composition is respected so shortcuts and list continuation never interrupt active input. When `maxLength` is set, attempting to type, paste or apply formatting past the limit announces the reached limit once per collision via a polite status region.

## Motion

`MarkdownEditor` stays still at rest. Switching between Write and Preview slides a monochrome baseline with brief travel softening over 200 ms and resolves the incoming preview over 120 ms while keeping the text area sharp on the first frame. Focusing the text area highlights the editor frame with a single misty halo and soft top radial light. Toolbar buttons and tabs soften and compress their inner icon or label inside fixed targets on press. When `maxLength` is set, the counter steps up in contrast near the limit and attempting to insert or format past it gives the editor frame a short sideways refusal shiver while popping the counter once. When reduced motion is active via the system preference or `data-motion="reduced"`, baseline travel, press softening, refusal shiver, counter pop and preview resolve transitions are disabled while keeping the border state and status announcement.

## Related

[Text area](/components/text-area) · [Comment thread](/components/comment-thread) · [Toolbar](/components/toolbar)
