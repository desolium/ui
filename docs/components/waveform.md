# Waveform

Scrub through a recording using its amplitude envelope.

## Usage

```tsx
import { Waveform } from '@desolium/iris'

export function Example() {
  return (
    <Waveform
      label="Take 03"
      duration={96}
      defaultValue={35}
      samples={Array.from(
        { length: 56 },
        (_, i) => 0.1 + 0.86 * Math.abs(Math.sin(i * 1.8) * Math.cos(i / 7)),
      )}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the control. |
| `value` | `number` | — | Position in seconds. |
| `defaultValue` | `number` | `0` | Initial uncontrolled value. |
| `onValueChange` | `(value: number) => void` | — | Receives the next value in seconds. |
| `samples` | `readonly number[]` | Required | Amplitudes normalized from 0 to 1. |
| `duration` | `number` | Required | Total length in seconds. |
| `disabled` | `boolean` | `false` | Blocks scrubbing and keyboard changes. |

## Keyboard and accessibility

Focus the timeline range input to step through the recording with arrow keys (1-second steps for clips of 10 seconds or longer, 0.1-second steps for shorter clips). Home and End jump to the start and end. Screen readers announce the elapsed time and total duration through `aria-valuetext`.

## Motion

Pointer drags capture the pointer so the playhead, illuminated bars and tabular timecode follow scrubbing directly with no lag or easing. Focus shows a soft misty contour around the waveform track that stays static at rest and simplifies in reduced motion.

## Related

[Dial](/components/dial) · [XY pad](/components/xy-pad)
