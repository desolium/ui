# Tooltip

Explain an icon on hover or keyboard focus.

## Usage

```tsx
import { useRef, useState } from 'react'
import { Bell, BellOff, CircleHelp, Star } from 'lucide-react'
import { Button, Tooltip } from '@desolium/iris'

export function Example() {
  const [favorite, setFavorite] = useState(false)
  const [alerts, setAlerts] = useState(true)
  const [help, setHelp] = useState(false)
  const wasOpen = useRef(false)
  return (
    <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
      <Tooltip
        trigger={
          <Button
            aria-label="Favorite"
            aria-pressed={favorite}
            size="icon"
            onClick={() => setFavorite(!favorite)}
          >
            <Star fill={favorite ? 'currentColor' : 'none'} size={18} />
          </Button>
        }
      >
        {favorite ? 'Remove from favorites' : 'Save to favorites'}
      </Tooltip>
      <Tooltip
        trigger={
          <Button
            aria-label="Project alerts"
            aria-pressed={alerts}
            size="icon"
            onClick={() => setAlerts(!alerts)}
          >
            {alerts ? (
              <Bell size={18} className="ir-change" />
            ) : (
              <BellOff size={18} className="ir-change" />
            )}
          </Button>
        }
      >
        {alerts ? 'Mute project alerts' : 'Enable project alerts'}
      </Tooltip>
      <Tooltip
        open={help}
        onOpenChange={setHelp}
        trigger={
          <Button
            size="icon"
            aria-label="Help with stars"
            onPointerDown={() => {
              wasOpen.current = help
            }}
            onClick={(e) => {
              e.preventDefault()
              setHelp(e.detail ? !wasOpen.current : !help)
            }}
          >
            <CircleHelp size={18} />
          </Button>
        }
      >
        Star a project to find it faster.
      </Tooltip>
    </div>
  )
}
```

Use a short explanation. Keep required instructions visible on touch screens. Use a popover for links, buttons or fields.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `trigger` | `ReactElement` | Required | One button that forwards its ref and event handlers. |
| `children` | `ReactNode` | Required | Content rendered inside the surface. |
| `side` | `'top' \| 'right' \| 'bottom' \| 'left'` | top | Preferred placement. Flips when space is tight. |
| `delay` | `number` | 180 | Hover delay in milliseconds before showing. |
| `open` | `boolean` | — | Controlled visibility. |
| `defaultOpen` | `boolean` | false | Initial visibility in uncontrolled mode. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when visibility changes. |

## Keyboard and accessibility

Focus on the trigger reveals the tooltip immediately. Escape closes it. The trigger still needs its own accessible name. In forced-colors mode the surface gains a visible border and arrow. In the example, tapping the help button toggles its explanation for touch users.

## Motion

A 180 ms hover delay avoids flashes when crossing controls, and moving directly to another tooltip skips the delay. The tip moves 4 px away from the trigger and sharpens from 6 px of blur over 120 ms. Keyboard focus skips the hover delay. Reduced motion skips travel and blur.

## Related

[Popover](/components/popover) · [Button](/components/button)
