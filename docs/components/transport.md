# Transport

Control audio or video playback with play and pause, track buttons, timed skips, a scrub bar with buffered progress and an optional loop toggle.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { Transport } from '@desolium/iris'

const takes = [
  { title: 'Take 03', duration: 156 },
  { title: 'Take 04', duration: 184 },
  { title: 'Take 05', duration: 121 },
]

export function Example() {
  const [index, setIndex] = useState(1)
  const [time, setTime] = useState(64)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(false)
  const timeRef = useRef(time)
  timeRef.current = time
  const take = takes[index]

  function open(next: number) {
    setIndex(next)
    setTime(0)
  }

  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      const next = timeRef.current + dt
      if (next < take.duration) {
        timeRef.current = next
        setTime(next)
        frame = requestAnimationFrame(step)
      } else if (loop) {
        timeRef.current = 0
        setTime(0)
        frame = requestAnimationFrame(step)
      } else if (index < takes.length - 1) {
        timeRef.current = 0
        open(index + 1)
      } else {
        timeRef.current = take.duration
        setTime(take.duration)
        setPlaying(false)
      }
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, loop, index, take.duration])

  return (
    <Transport
      label={take.title}
      title={take.title}
      duration={take.duration}
      value={time}
      onValueChange={setTime}
      playing={playing}
      onPlayingChange={(next) => {
        if (next && time >= take.duration) setTime(0)
        setPlaying(next)
      }}
      onPrevious={() => open(index - 1)}
      onNext={() => open(index + 1)}
      hasPrevious={index > 0}
      hasNext={index < takes.length - 1}
      buffered={Math.min(take.duration, time + 48)}
      loop={loop}
      onLoopChange={setLoop}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the playback control group and its seek slider. |
| `duration` | `number` | Required | Total media length in seconds. |
| `value` | `number` | — | Controlled playback position in seconds. |
| `defaultValue` | `number` | 0 | Initial uncontrolled playback position in seconds. |
| `onValueChange` | `(value: number) => void` | — | Receives the next playback position when scrubbing, stepping or skipping. |
| `playing` | `boolean` | — | Controlled play state. |
| `defaultPlaying` | `boolean` | false | Initial uncontrolled play state. |
| `onPlayingChange` | `(playing: boolean) => void` | — | Receives the next play state when Play, Pause or Space activates. |
| `buffered` | `number` | — | Buffered range in seconds rendered beneath the played progress bar. |
| `skip` | `number` | 5 | Number of seconds moved by the skip back and skip forward buttons. |
| `loop` | `boolean` | — | Controlled loop state; providing `loop` or `onLoopChange` shows the loop button. |
| `onLoopChange` | `(loop: boolean) => void` | — | Receives the next loop state when the loop toggle is pressed. |
| `title` | `ReactNode` | — | Name of the current track, shown between the two times and announced when it changes. |
| `onPrevious` | `() => void` | — | Shows the Previous track button. Past the first three seconds it returns to the start instead. |
| `onNext` | `() => void` | — | Shows the Next track button. |
| `hasPrevious` | `boolean` | `true` | Whether a track comes before this one. |
| `hasNext` | `boolean` | `true` | Whether a track comes after this one. |
| `disabled` | `boolean` | false | Disables scrubbing, skipping, playback and loop controls. |

## Keyboard and accessibility

Tab moves through the seek slider, the previous track, skip back, play or pause, skip forward and next track buttons, and the optional loop button. On the seek slider, Left and Down step backward by one second, Right and Up step forward by one second, Shift with arrows or Page Up and Page Down step by the skip interval, and Home and End jump to the start and end. The slider exposes spoken time through `aria-valuetext`, such as `"1 minute 4 seconds"`. Pressing Space while focus is inside the control and not on a button toggles play or pause without scrolling the page. Each button exposes an explicit accessible name, the loop button reports its state with `aria-pressed`, and reaching the end or skipping against the start or end announces the boundary once per collision through a polite live region.

## Motion

The played fill, thumb and elapsed readout track pointer drags directly with no transition lag, including while playing. Pressing the circular play button softens and compresses its face and icon inside a fixed thirty-two-pixel target, and swapping between Play and Pause resolves over `--iris-fast`. The other buttons use the same size, so only the fill sets Play apart. Reaching the end gathers a brief monochrome light along the track and pops the duration readout, while skipping against the start or end leans that skip button toward the boundary and highlights the matching timestamp; reduced motion keeps the boundary highlight without travel, glow or scaling.

## Related

[Waveform](/components/waveform) · [Timeline](/components/timeline)
