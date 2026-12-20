# Popover

Adjust a setting beside the control that opened it.

## Usage

```tsx
import { useState } from 'react'
import { Volume1, Volume2, VolumeX } from 'lucide-react'
import { Button, Popover, Slider } from '@desolium/iris'

const waveform =
  'M2 8v4M6 6v8M10 3v14M14 6v8M18 8v4M22 5v10M26 2v16M30 6v8M34 7v6M38 4v12M42 6v8M46 8v4'
export function Example() {
  const [volume, adjust] = useState(38)
  const Speaker = volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2
  return (
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <Popover
        label="Playback level"
        trigger={
          <Button style={{ maxWidth: '100%' }}>
            <Speaker size={18} />
            Volume
            <svg
              width="48"
              height="20"
              viewBox="0 0 48 20"
              strokeLinecap="round"
              style={{ flexShrink: 1 }}
              aria-hidden
            >
              <path d={waveform} stroke="var(--iris-rim)" />
              <path
                d={waveform}
                stroke="currentColor"
                style={{ clipPath: 'inset(0 ' + (100 - volume) + '% 0 0)' }}
              />
            </svg>
            <span className="ir-value" style={{ minWidth: '4ch', textAlign: 'end' }}>
              {volume}%
            </span>
          </Button>
        }
      >
        <Slider label="Output" value={volume} onValueChange={adjust} unit="%" />
      </Popover>
    </div>
  )
}
```

Use a small surface with a single purpose. Store edits outside the popover when they need to survive closing. For essential confirmation, use Dialog.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the surface. |
| `trigger` | `ReactElement` | Required | One button that forwards its ref and event handlers. |
| `children` | `ReactNode` | Required | Content rendered inside the surface. |
| `align` | `'start' \| 'center' \| 'end'` | center | Alignment along the anchor edge. |
| `side` | `'top' \| 'right' \| 'bottom' \| 'left'` | bottom | Preferred side relative to the trigger. Flips if space is tight. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when visibility changes. |

## Keyboard and accessibility

The trigger opens the panel and moves focus inside. Tab visits the controls within the surface. If focus is inside a nonempty nested search field, Escape clears that query first; pressing Escape again dismisses the popover and returns focus to the trigger unless focus has already moved elsewhere.

## Motion

The panel opens from the side nearest its trigger and sharpens from 6 px of blur over 220 ms. A press or keystroke finishes the entrance immediately so controls stay crisp during direct input. Escape releases focus immediately so the next key press can reopen the panel. Reduced motion removes travel and blur.

## Related

[Tooltip](/components/tooltip) · [Dialog](/components/dialog)
