# Timeline

Arrange and trim clips on parallel tracks with snap boundaries, a scrubbable playhead and zoom.

## Usage

```tsx
import { useState } from 'react'
import { Timeline, type TimelineClip, type TimelineTrack } from '@desolium/iris'

const tracks: TimelineTrack[] = [
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
]

const initialClips: TimelineClip[] = [
  { id: 'intro', track: 'video', label: 'Intro', start: 0, end: 2.5 },
  { id: 'scene', track: 'video', label: 'Wide shot', start: 3, end: 7.25 },
  { id: 'outro', track: 'video', label: 'Outro', start: 7.75, end: 10 },
  { id: 'score', track: 'audio', label: 'Ambient score', start: 0.5, end: 8.5 },
]

export function Example() {
  const [time, setTime] = useState(2.5)
  return (
    <Timeline
      label="Sequence"
      duration={10}
      tracks={tracks}
      defaultClips={initialClips}
      time={time}
      onTimeChange={setTime}
    />
  )
}
```

Drag any clip body to slide it along its track, drag either edge handle to trim its start or end, or click and drag the ruler to scrub the playhead. Clips clamp to the sequence duration and stop at neighboring clips on the same track.

Zoom with the buttons, a trackpad pinch or a wheel with Control or Command held. The moment under the pointer stays in place, the ruler shows finer marks, and a drag near either end scrolls the tracks.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the timeline group, readout and playhead slider. |
| `duration` | `number` | Required | Total sequence length in seconds. |
| `tracks` | `readonly TimelineTrack[]` | Required | Ordered track definitions with `id` and `label`. |
| `clips` | `readonly TimelineClip[]` | — | Controlled list of clips with `id`, `track`, `label`, `start` and `end`. |
| `defaultClips` | `readonly TimelineClip[]` | `[]` | Initial uncontrolled clips. |
| `onClipsChange` | `(clips: TimelineClip[]) => void` | — | Receives the updated clip list after each move or trim. |
| `snap` | `number` | `0.25` | Snap increment and minimum clip length in seconds. |
| `time` | `number` | — | Controlled playhead position in seconds. |
| `onTimeChange` | `(time: number) => void` | — | Receives the playhead position when the ruler is clicked, dragged or adjusted by keyboard. |
| `zoom` | `number` | — | Controlled scale, where `1` shows the whole sequence. |
| `defaultZoom` | `number` | `1` | Initial uncontrolled scale. |
| `onZoomChange` | `(zoom: number) => void` | — | Receives the next scale. |
| `maxZoom` | `number` | `8` | Largest scale. Pass `1` to remove zooming and its buttons. |
| `disabled` | `boolean` | `false` | Blocks clip movement, trimming and playhead scrubbing. |

## Keyboard and accessibility

With focus anywhere in the timeline, `+` and `-` change the scale and `0` shows everything again. Tab reaches the zoom buttons, then the playhead ruler and then each clip in track order. On the playhead ruler, Arrow keys scrub by one snap and Home or End jump to `0` or `duration`. Each clip announces its name and span, such as `"Intro, 0 to 2.5 seconds"`. On a focused clip, Left and Right move the clip by one snap, Shift+Left and Shift+Right trim its end, and Alt+Left and Alt+Right trim its start without overlapping neighbors or shrinking below one snap. Meeting a neighboring clip, the start or end of the track, or the minimum clip length announces the boundary once per collision via a polite status region, and releasing a dragged clip announces its settled span.

## Motion

Clip dragging, edge trimming and playhead scrubbing follow the pointer directly with no easing or transition delay. When a clip meets a neighboring clip, the neighbor leans briefly away and strengthens its border while the dragged clip stays locked under the pointer; meeting the start or end of a track illuminates that edge and nudges the matching ruler tick. Releasing a moved or trimmed clip settles it with a soft mist glow, while reduced motion skips the lean, glow and hover transitions and keeps the boundary highlight and status announcements.

## Related

[Transport](/components/transport) · [Layer list](/components/layer-list)
