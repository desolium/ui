# Find replace

Compact editor search and replace bar with live match readouts, regex validation and toggleable search flags.

## Usage

```tsx
import { useMemo, useState } from 'react'
import { FindReplace, type FindReplaceOptions } from '@desolium/iris'

const sampleSource = [
  'const tokenScale = 4',
  'const focusEdge = "var(--iris-focus-edge)"',
  'const focusHalo = "var(--iris-focus-halo)"',
  'export function computeFocus(edge: string, halo: string) {',
  '  return { edge: edge || focusEdge, halo: halo || focusHalo, step: tokenScale }',
  '}',
].join('\n')

function buildPattern(query: string, opts: FindReplaceOptions): RegExp | null {
  if (!query) return null
  try {
    const escaped = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const source = opts.wholeWord ? `\\b(?:${escaped})\\b` : escaped
    return new RegExp(source, opts.caseSensitive ? 'g' : 'gi')
  } catch {
    return null
  }
}

export function Example() {
  const [source, setSource] = useState(sampleSource)
  const [query, setQuery] = useState('focus')
  const [replacement, setReplacement] = useState('ring')
  const [options, setOptions] = useState<FindReplaceOptions>({
    caseSensitive: false,
    wholeWord: false,
    regex: false,
  })
  const [index, setIndex] = useState(0)

  const matches = useMemo(() => {
    const pattern = buildPattern(query, options)
    if (!pattern) return [] as Array<{ start: number; end: number }>
    const found: Array<{ start: number; end: number }> = []
    let hit = pattern.exec(source)
    while (hit) {
      if (hit[0].length === 0) {
        pattern.lastIndex += 1
      } else {
        found.push({ start: hit.index, end: hit.index + hit[0].length })
      }
      hit = pattern.exec(source)
    }
    return found
  }, [source, query, options])

  const active = matches.length ? ((index % matches.length) + matches.length) % matches.length : 0

  function replaceCurrent(nextText: string) {
    const hit = matches[active]
    if (!hit) return
    setSource(source.slice(0, hit.start) + nextText + source.slice(hit.end))
  }

  function replaceEvery(nextText: string) {
    const pattern = buildPattern(query, options)
    if (!pattern) return
    setSource(source.replace(pattern, nextText))
    setIndex(0)
  }

  return (
    <div className="iris" style={{ display: 'grid', gap: 12, width: '100%' }}>
      <FindReplace
        query={query}
        onQueryChange={(next) => {
          setQuery(next)
          setIndex(0)
        }}
        replacement={replacement}
        onReplacementChange={setReplacement}
        options={options}
        onOptionsChange={(next) => {
          setOptions(next)
          setIndex(0)
        }}
        matchCount={matches.length}
        currentMatch={matches.length ? active + 1 : 0}
        onNext={() => setIndex((i) => i + 1)}
        onPrevious={() => setIndex((i) => i - 1)}
        onReplace={replaceCurrent}
        onReplaceAll={replaceEvery}
        defaultReplaceOpen
      />
      <pre
        tabIndex={0}
        aria-label="Document preview"
        style={{
          margin: 0,
          padding: 12,
          borderRadius: 'var(--iris-control)',
          border: '1px solid var(--iris-edge)',
          background: 'var(--iris-layer)',
          color: 'var(--iris-body)',
          font: '450 12.5px/20px var(--iris-mono)',
          overflowX: 'auto',
          whiteSpace: 'pre',
        }}
      >
        {matches.length === 0
          ? source
          : matches.map((hit, i) => {
              const prevEnd = i === 0 ? 0 : matches[i - 1].end
              const tail = i === matches.length - 1 ? source.slice(hit.end) : ''
              return (
                <span key={hit.start}>
                  {source.slice(prevEnd, hit.start)}
                  <mark
                    style={{
                      background: i === active ? 'var(--iris-primary)' : 'var(--iris-wash)',
                      color: i === active ? 'var(--iris-inverse)' : 'var(--iris-text)',
                      borderRadius: 3,
                      paddingInline: 1,
                    }}
                  >
                    {source.slice(hit.start, hit.end)}
                  </mark>
                  {tail}
                </span>
              )
            })}
      </pre>
    </div>
  )
}
```

Toggle the regex button and type an unclosed bracket such as `[focus` to inspect the inline regex validation state and refusal answer.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | `'Find and replace'` | Accessible landmark label for the `role="search"` region. |
| `query` | `string` | — | Controlled search query string. |
| `defaultQuery` | `string` | `''` | Initial uncontrolled search query. |
| `onQueryChange` | `(query: string) => void` | — | Called whenever the query input changes or clears. |
| `replacement` | `string` | — | Controlled replacement string. |
| `defaultReplacement` | `string` | `''` | Initial uncontrolled replacement string. |
| `onReplacementChange` | `(replacement: string) => void` | — | Called whenever the replacement input changes. |
| `options` | `FindReplaceOptions` | — | Controlled `{ caseSensitive, wholeWord, regex }` toggle state. |
| `defaultOptions` | `Partial<FindReplaceOptions>` | All `false` | Initial toggle states when uncontrolled. |
| `onOptionsChange` | `(options: FindReplaceOptions) => void` | — | Receives the next option object when a flag button is toggled. |
| `matchCount` | `number` | — | Total matches found; renders `2 of 14` or `No results` inside the query box when set. |
| `currentMatch` | `number` | `1` | 1-based index of the active match shown in the tabular readout. |
| `onNext` | `() => void` | — | Called when Next is clicked or Enter is pressed in the query field. |
| `onPrevious` | `() => void` | — | Called when Previous is clicked or Shift+Enter is pressed in the query field. |
| `onReplace` | `(replacement: string) => void` | — | Called when Replace is activated or Enter is pressed in the replace field. |
| `onReplaceAll` | `(replacement: string) => void` | — | Called when Replace all is activated or Shift/Ctrl/Cmd+Enter is pressed in the replace field. |
| `onClose` | `() => void` | — | Displays a close button and runs on Escape from either input. |
| `replaceOpen` | `boolean` | — | Controlled visibility of the replace row. |
| `defaultReplaceOpen` | `boolean` | `false` | Initial expanded state of the replace row when uncontrolled. |
| `onReplaceOpenChange` | `(open: boolean) => void` | — | Called when the disclosure toggle opens or closes the replace row. |
| `allowReplace` | `boolean` | `true` | Hides the disclosure button and replace row for find-only bars when `false`. |
| `queryPlaceholder` | `string` | `'Find…'` | Placeholder for the find input. |
| `replacePlaceholder` | `string` | `'Replace…'` | Placeholder for the replace input. |
| `error` | `string` | — | External error message; overrides auto-detected regex syntax errors when provided. |
| `size` | `ControlSize` | `'small'` | `'small'` renders a compact 32 px editor bar; `'medium'` renders 40 px controls. |
| `disabled` | `boolean` | `false` | Dims the bar and blocks all inputs, toggles and actions. |
| `className` | `string` | — | Additional class name on the outer bar. |

## Keyboard and accessibility

The bar renders as a named `role="search"` landmark. In the query input, press Enter for the next match and Shift+Enter for the previous match. In the replace input, press Enter to replace the current match and Shift+Enter or Cmd/Ctrl+Enter to replace all matches. Pressing Escape invokes `onClose` when provided; otherwise Escape clears a non-empty query or returns focus from the replace field to the query field. Match Case, Whole Word and Regex buttons expose `aria-pressed`, the disclosure button exposes `aria-expanded` and `aria-controls`, the match readout announces updates politely with tabular figures, and invalid regex patterns render inside `role="alert"` linked to the query input via `aria-describedby`.

## Motion

Each input highlights only its own single-edge contour and soft halo on focus while keeping typed text and match counts sharp. Toggle, navigation and replace buttons compress softly on press through `pressFeedback`, the disclosure chevron rotates 90 degrees with `--iris-rebound`, and expanding the replace row resolves it smoothly into view. Entering an invalid regular expression or stepping when there are no matches gives the query field a single horizontal refusal shiver, while completing a replacement gathers a quiet mist glow on the replace field. Reduced motion skips rotation, glow, refusal, resolve fade and press compression while keeping active states, dashed error borders and status announcements.

## Related

[Search field](/components/search-field) · [Code block](/components/code-block) · [Log viewer](/components/log-viewer)
