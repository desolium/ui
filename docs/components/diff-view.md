# Diff view

Compare two versions of a text line by line with word-level marks, collapsible context and a change summary.

## Usage

```tsx
import { DiffView } from '@desolium/iris'

const before = [
  'host: 127.0.0.1',
  'port: 3000',
  'timeout: 5000',
  'retries: 2',
  'log: warn',
].join('\n')

const after = [
  'host: 127.0.0.1',
  'port: 8080',
  'timeout: 5000',
  'retries: 2',
  'cache: true',
  'log: warn',
].join('\n')

export function Example() {
  return <DiffView label="server.yaml" before={before} after={after} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `before` | `string` | Required | Original text. Windows line endings and a single trailing newline are normalized. |
| `after` | `string` | Required | Updated text compared against `before`. |
| `label` | `string` | — | File name or title shown in the header and used as the accessible group name. |
| `view` | `'unified' \| 'split'` | `'unified'` | Layout mode. `split` renders both versions side by side when at least 480 px wide and falls back to `unified` on narrower containers. |
| `context` | `number` | `3` | Unchanged lines kept visible around each change before collapsing longer runs. |
| `beforeLabel` | `string` | `'Before'` | Column heading for the original version in split view, or shown in the header when explicitly set in unified view. |
| `afterLabel` | `string` | `'After'` | Column heading for the updated version in split view, or shown in the header when explicitly set in unified view. |

## Keyboard and accessibility

Added and removed lines never rely on color alone: added lines pair a `+` sign with a solid start bar, heavier text weight and underlined `<ins>` word marks, while removed lines pair a `−` sign with a dashed start bar, diagonal hatch texture, lighter text weight and struck-through `<del>` word marks. Each changed line includes screen-reader text announcing `added` or `removed`, and the header summary provides an accessible count (`N added, M removed`). Line numbers render through generated content with `aria-hidden="true"` so they stay out of text selection and screen-reader output. Collapsed unchanged runs expand from full-width buttons using Enter or Space, moving focus to the first revealed line and announcing the revealed line count in a polite `role="status"` region. When the diff overflows, the scroll container becomes keyboard focusable (`tabIndex={0}`) with a single misty halo on the outer panel edge and a system outline in forced-colors mode.

## Motion

At rest nothing animates. Pressing an unchanged-lines fold button softens its inner label briefly while the row stays fixed, and newly revealed lines resolve in place over 120 ms. Reduced motion reveals expanded lines immediately without blur or travel.

## Related

[Code block](/components/code-block) · [Comparison](/components/comparison)
