# Shortcut recorder

Record a keyboard combination for a custom command.

## Usage

```tsx
import { ShortcutRecorder } from '@desolium/iris'

export function Example() {
  return <ShortcutRecorder label="Quick capture" defaultValue="Shift K" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible prefix and resting hint below the recorder. |
| `value` | `string` | — | Controlled shortcut string such as `'Shift K'`. |
| `defaultValue` | `string` | `''` | Initial uncontrolled shortcut string. |
| `onValueChange` | `(value: string) => void` | — | Receives the recorded combination or an empty string when cleared. |
| `disabled` | `boolean` | `false` | Blocks starting recording or changing the shortcut. |

## Keyboard and accessibility

Activate the button with Enter, Space or click to arm recording (`aria-pressed="true"`). Press a modifier combination (using `⌘`, `Ctrl`, `Alt` or `Shift`) or a function key (`F1`–`F24`) to store it; modifier keys alone stay armed until another key is pressed. Unmodified non-function keys and lock keys stay armed, display a reminder in the hint below the recorder and announce the requirement once per collision via the polite status region. Press Escape or Tab away to cancel without changing the current shortcut. Press unmodified Backspace or Delete to clear the shortcut; combinations such as `⌘ Backspace` record normally. Recording state and outcomes are announced via a polite status region.

## Motion

Arming the recorder switches the button border to a dashed focus contour and resolves the recording prompt in place over 120 ms without changing the button footprint. Capturing a valid combination lights the button surface with a soft mist glow while the key badges pop into place; pressing an invalid key gives the recorder a brief refusal shiver. Reduced motion skips the resolve, glow, pop and shiver while keeping the hint, key badges and status announcements.

## Related

[Command menu](/components/command-menu) · [Button](/components/button) · [PIN input](/components/pin-input)
