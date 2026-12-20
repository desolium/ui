# Toast

Confirm a result while keeping focus on the task.

## Usage

```tsx
import { useRef, useState } from 'react'
import { Bell, Check, Undo2 } from 'lucide-react'
import { Button, Toast } from '@desolium/iris'

export function Example() {
  const [open, show] = useState(false)
  const [undone, undo] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const notification = useRef<HTMLDivElement>(null)
  function dismiss() {
    if (notification.current?.contains(document.activeElement))
      trigger.current?.focus({ preventScroll: true })
    show(false)
  }
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        minHeight: 120,
        maxWidth: 348,
        marginInline: 'auto',
      }}
    >
      <Button
        ref={trigger}
        tabIndex={open ? -1 : 0}
        onClick={() => {
          undo(false)
          show(true)
        }}
      >
        <Bell size={16} />
        Show notification
      </Button>
      <div
        ref={notification}
        style={{ position: 'absolute', insetInline: 0, pointerEvents: open ? 'auto' : 'none' }}
      >
        <Toast
          title={undone ? 'Export undone' : 'Export complete'}
          description="Orbit.wav · 4.2 MB"
          open={open}
          onDismiss={dismiss}
          milestone={!undone}
          duration={undone ? 2400 : 6300}
          action={
            <Button size="small" onClick={() => (undone ? dismiss() : undo(true))}>
              <span key={String(undone)} className="ir-change">
                {undone ? (
                  <>
                    <Check size={14} />
                    Done
                  </>
                ) : (
                  <>
                    <Undo2 size={14} />
                    Undo
                  </>
                )}
              </span>
            </Button>
          }
        />
      </div>
    </div>
  )
}
```

The example uses `lucide-react` icons and simulates undoing an export. Place the message in a dedicated notification region so surrounding controls stay in place. Allow at least 6000 ms for a milestone. Set `duration` to 0 for manual dismissal. Keep persistent errors beside their controls.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `open` | `boolean` | Required | Controls whether the toast is shown. |
| `title` | `string` | Required | Brief outcome headline. |
| `description` | `string` | — | Optional supporting detail below the title. |
| `onDismiss` | `() => void` | Required | Closes the notification in parent state. |
| `action` | `ReactNode` | — | Optional recovery or follow-up control. |
| `duration` | `number` | `5000` | Milliseconds before automatic dismissal. Use `0` to keep open until dismissed. |
| `milestone` | `boolean` | `false` | Traces a single six-second orbit around the leading icon. |
| `icon` | `ReactNode` | Check circle | Optional leading icon; pass `null` to omit. |

## Keyboard and accessibility

The message uses a polite atomic status region (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`), so updating the title or description announces the complete outcome without stealing focus. Hovering with a pointer, focusing inside the toast or holding a touch drag pauses the remaining auto-dismiss timer and resumes it when leaving. The close button and Escape key (when focus is inside) always remain available alongside touch swipe dismissal, and `inert` removes a closing toast from the tab order immediately. Return focus to the opener only when focus was inside the notification, as shown in the example.

## Motion

The notification rises 10 px and sharpens from 6 px of blur over 220 ms. A milestone traces one six-second orbit around the icon and stops. When a new notification arrives while a toast is already open, the card catches a brief misty glow, the icon pops once and replacement text sharpens over 120 ms. A hairline along the bottom edge tracks the active auto-dismiss timer and pauses with stronger contrast under the pointer or focus. On touch, horizontal dragging tracks the finger 1:1 with no transition lag, gliding out past the dismiss threshold and returning softly with a damped rebound when released early. Closing releases underlying controls immediately and fades the surface over 120 ms; reopening during the fade reverses smoothly from the current frame. Reduced motion skips travel, orbit, glow, blur, fade and swipe slide, unmounting immediately on dismiss.

## Related

[Notification list](/components/notification-list) · [Dialog](/components/dialog) · [Badge](/components/badge)
