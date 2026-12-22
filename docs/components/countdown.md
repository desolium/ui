# Countdown

Display a tabular monospace countdown or stopwatch with an optional progress bar, interactive controls and a low-time caution threshold.

## Usage

```tsx
import { Countdown } from '@desolium/iris'

export function Example() {
  return (
    <Countdown
      label="Deploy window"
      duration={180}
      warnBelow={30}
    />
  )
}
```

The timer starts paused by default (`autoStart={false}`) so previews and dense surfaces stay still at rest. Pass `mode="stopwatch"` to count up from `00:00` against an optional `duration` target.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `duration` | `number` | Required | Total duration in seconds for countdown mode, or optional target duration in stopwatch mode. |
| `label` | `string` | — | Visible heading and accessible name for the timer group and buttons. |
| `mode` | `'countdown' \| 'stopwatch'` | `'countdown'` | Counts down toward `00:00` or up from `00:00`. |
| `autoStart` | `boolean` | `false` | Starts ticking on mount when `true`. Keep `false` on gallery previews and dense panels. |
| `running` | `boolean` | — | Controlled running state. |
| `onRunningChange` | `(running: boolean) => void` | — | Called when Start or Pause is pressed or when a countdown reaches zero. |
| `controls` | `boolean` | `true` | Shows Start/Pause and Reset controls beside the readout. |
| `showProgress` | `boolean` | `true` | Shows the slim progress track representing remaining (or elapsed) fraction when `duration > 0`. |
| `showHours` | `boolean` | `false` | Always formats time as `HH:MM:SS`. Enabled automatically at 3600 seconds or above. |
| `warnBelow` | `number` | — | Remaining-second threshold in countdown mode at which the labeled `"Low time"` caution mark appears. |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | Adjusts readout scale and card padding. |
| `onComplete` | `() => void` | — | Runs once when a countdown reaches zero or when a stopwatch reaches its target `duration`. |
| `onTick` | `(seconds: number) => void` | — | Runs once per displayed whole second with remaining or elapsed seconds. |
| `plain` | `boolean` | `false` | Drops the outer card border and padding when embedded inside an existing panel. |

## Keyboard and accessibility

Tab moves through the Start/Pause and Reset buttons when `controls` is enabled; Enter or Space activates them. Activating Reset returns focus cleanly to Start before Reset disables so keyboard focus never drops to the document body. The `<time>` readout sets `role="timer"` with `aria-live="off"` and a valid ISO 8601 `dateTime` duration so screen readers never announce every passing second. Instead, a polite `role="status"` live region announces only milestone transitions once: starting, pausing with the current time, resetting, crossing `warnBelow` and finishing. Caution and completion colors appear strictly on labeled status pills paired with distinct icons while the digits and progress track remain monochrome.

## Motion

At rest nothing animates and no interval runs. While running, only the changed clock digits update on each second tick, and visual ticks pause automatically when the timer scrolls offscreen or the browser tab is hidden, catching up without drift on return. Pressing Start or Pause softens the icon and label inside a fixed-width button target and resolves the swapped label over 120 ms without shifting layout. The slim progress bar scales smoothly over 200 ms on each second tick, and the readout pops once with `respond(..., 'pop')` when the timer finishes. Reduced motion snaps every label swap and track update in a single frame.

## Related

[Progress](/components/progress) · [Meter](/components/meter) · [Time field](/components/time-field)
