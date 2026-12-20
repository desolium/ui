# Code block

Display read-only source code with sticky line numbers, line highlights, optional color and a fixed-width copy action.

## Usage

```tsx
import { CodeBlock } from '@desolium/iris'

const snippet = [
  '// Waits longer after each try',
  'function delay(n: number) {',
  '  const ms = 200 * 2 ** n',
  '  const cap = 4000',
  '  return Math.min(ms, cap)',
  '}',
  'const wait = delay(2)',
].join('\n')

export function Example() {
  return (
    <CodeBlock
      label="retry.ts"
      language="TypeScript"
      syntax
      code={snippet}
      highlight={[3, 5]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `code` | `string` | Required | Source text to display and copy. Windows line endings and a single trailing newline are normalized. |
| `label` | `string` | — | File name or title shown in the header and used to name the block and copy button. |
| `language` | `string` | — | Language name shown as plain text in the header. Hidden when `label` is a file name that already ends with it, such as `config.json`. |
| `syntax` | `boolean` | `false` | Colors comments, strings, numbers, keywords, functions, types and properties. Reads the language from `language`, then from the extension in `label`. |
| `lineNumbers` | `boolean` | `true` | Shows non-selectable sticky line numbers in the start gutter. |
| `startLine` | `number` | `1` | First line number displayed in the gutter and matched by `highlight`. |
| `highlight` | `readonly number[]` | — | Line numbers emphasized with a soft wash and a thin marker at the start. |
| `wrap` | `boolean` | `false` | Wraps long lines inside the panel instead of scrolling horizontally. |
| `maxHeight` | `number \| string` | — | Caps the scroll container height and enables vertical scrolling when exceeded. |
| `renderLine` | `(line: string, index: number) => ReactNode` | — | Custom line renderer for another highlighter or inline annotations. It takes the place of `syntax`. |
| `onCopy` | `(code: string) => void` | — | Runs with the normalized source text after it is written to the clipboard. |

The built-in coloring covers TypeScript, JavaScript and similar languages, JSON, CSS, HTML, Python, YAML and shell scripts. It reads words and punctuation rather than full grammar, and an unknown language stays plain. Every color passes a contrast of 4.5:1 in both themes. Pass your own highlighter through `renderLine` when you need more.

## Keyboard and accessibility

Tab moves to the copy button, which keeps a visible focus edge and activates on Enter or Space. Line numbers render through generated content with `aria-hidden="true"`, so they stay out of text selection, clipboard copies and screen-reader output. When clipboard access succeeds, a polite `role="status"` region announces `Copied`; if clipboard access is blocked, the code text is selected and `Selection ready to copy` is announced. The scroll container becomes focusable (`tabIndex={0}`) with `role="region"` only when its content overflows horizontally or vertically, showing a single misty focus halo on the outer panel edge (and a system outline in forced-colors mode) so keyboard users can scroll with arrow keys and Page Up or Page Down.

## Motion

At rest nothing animates. Pressing the copy button softens the inner icon and label briefly while the outer target stays fixed, then swaps `Copy` to `Copied` and the icon to a check mark over 120 ms without changing the button width before returning after 2 seconds. Reduced motion swaps the label and icon immediately.

## Related

[Diff view](/components/diff-view) · [Copy field](/components/copy-field)
