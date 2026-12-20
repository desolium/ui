# Button

Start an action and show its result in place.

## Usage

```tsx
import { useEffect, useState } from 'react'
import { Check, Copy, Plus, Star } from 'lucide-react'
import { Button } from '@desolium/iris'

const buttonImport = "import { Button } from '@desolium/iris'"

export function Example() {
  const [build, setBuild] = useState<'ready' | 'building' | 'done'>('ready')
  const [starred, setStarred] = useState(false)
  const [copies, setCopies] = useState(0)
  useEffect(() => {
    if (build === 'ready') return
    const timer = setTimeout(
      () => setBuild(build === 'building' ? 'done' : 'ready'),
      build === 'building' ? 1100 : 1800
    )
    return () => clearTimeout(timer)
  }, [build])
  useEffect(() => {
    if (!copies) return
    const timer = setTimeout(() => setCopies(0), 1800)
    return () => clearTimeout(timer)
  }, [copies])
  async function copyImport() {
    try {
      await navigator.clipboard.writeText(buttonImport)
      setCopies((count) => count + 1)
    } catch {
      window.prompt('Copy this import', buttonImport)
    }
  }
  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
        maxWidth: 284,
        marginInline: 'auto'
      }}
    >
      <Button
        variant="primary"
        onClick={() => setBuild('building')}
        loading={build === 'building'}
        style={{ flex: '1 0 108px', paddingInline: 8 }}
        aria-live="polite"
      >
        <span key={build} className="ir-change">
          {build === 'ready' ? (
            <>
              <Plus size={16} />
              New build
            </>
          ) : build === 'building' ? (
            'Building'
          ) : (
            <>
              <Check size={16} />
              Done
            </>
          )}
        </span>
      </Button>
      <Button
        onClick={copyImport}
        title="Copy button import"
        style={{ flex: '1 0 88px', paddingInline: 8 }}
        aria-live="polite"
      >
        <span key={copies ? 'copied' : 'copy'} className="ir-change">
          {copies ? (
            <>
              <Check size={16} />
              Copied
            </>
          ) : (
            <>
              <Copy size={16} />
              Copy
            </>
          )}
        </span>
      </Button>
      <Button
        size="icon"
        aria-label="Favorite"
        aria-pressed={starred}
        onClick={() => setStarred((value) => !value)}
      >
        <Star size={18} fill={starred ? 'currentColor' : 'none'} />
      </Button>
    </div>
  )
}
```

The build timer simulates a request. In your app, set `loading` while the request runs and show its result when it settles. Reserve enough width for the longest label. The icons come from `lucide-react`. See [Motion](/docs/motion) for a save example with retry.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `variant` | `primary \| secondary \| ghost \| danger` | secondary | Choose the emphasis for the action. Keep `danger` for the last step of something that can’t be undone. |
| `size` | `small \| medium \| icon \| icon-small` | medium | 32 px, 40 px, a square 40 px or a square 32 px control. |
| `loading` | `boolean` | false | Adds a spinner, sets aria-busy and prevents a second submission. |
| `type` | `button \| submit \| reset` | button | Native button behavior. |
| `disabled` | `boolean` | false | Blocks interaction. |
| `children` | `ReactNode` | Required | Content rendered inside the surface. |
| `...props` | `ButtonHTMLAttributes` | — | Includes onClick, aria-label, form, name and className. |

## Keyboard and accessibility

Enter and Space activate the button. A loading button keeps focus, reports `aria-busy` and `aria-disabled`, and ignores repeat clicks. Use `disabled` to remove a blocked action from the tab order. Name icon buttons and expose a toggle's state with `aria-pressed`.

## Motion

Hold the button with a pointer, Enter or Space. The surface, label and icon shrink to 97% and stay soft until release. A quick tap gets the same feedback. The content sharpens over 120 ms as the surface springs back. The hit target and focus edge stay in place throughout.

When `loading` clears on an enabled button, a brief monochrome halo gathers around the surface and fades out. Use `ir-change` to bring a new label into focus once. Copying again extends the confirmation without replaying the label change. Reduced motion keeps the surface and contents sharp and skips the completion halo.

## Related

[Hold button](/components/hold-button) · [Progress](/components/progress) · [Toast](/components/toast)
