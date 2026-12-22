# Histogram

Inspect tonal distribution across luminance or RGB channels and adjust black, midtone gamma and white levels directly.

## Usage

```tsx
import { useState } from 'react'
import { Histogram, type HistogramData, type HistogramLevels } from '@desolium/iris'

const sampleData: HistogramData = {
  luminance: [
    3, 5, 8, 13, 19, 28, 36, 44, 52, 59, 63, 68, 74, 81, 86, 84,
    78, 71, 66, 62, 58, 55, 51, 49, 53, 59, 67, 73, 76, 72, 64, 56,
    48, 41, 35, 31, 28, 25, 22, 20, 19, 17, 15, 13, 11, 9, 8, 7,
    6, 5, 4, 4, 3, 3, 2, 2, 2, 3, 4, 5, 4, 3, 2, 1,
  ],
  red: [
    2, 4, 6, 10, 16, 24, 31, 40, 48, 57, 65, 72, 79, 85, 88, 86,
    80, 73, 65, 58, 54, 51, 49, 48, 50, 56, 64, 71, 75, 71, 63, 55,
    49, 44, 39, 34, 30, 27, 24, 22, 20, 18, 16, 14, 12, 10, 9, 8,
    7, 6, 5, 4, 4, 3, 3, 2, 2, 3, 4, 6, 5, 3, 2, 1,
  ],
  green: [
    3, 5, 8, 13, 20, 29, 37, 45, 53, 59, 63, 68, 74, 81, 86, 83,
    77, 70, 66, 62, 59, 56, 52, 50, 54, 60, 68, 74, 76, 71, 63, 55,
    47, 40, 34, 30, 27, 24, 21, 19, 18, 16, 14, 12, 10, 8, 7, 6,
    5, 4, 4, 3, 3, 2, 2, 2, 2, 3, 4, 5, 4, 3, 2, 1,
  ],
  blue: [
    5, 8, 12, 18, 26, 35, 43, 50, 56, 60, 61, 63, 67, 73, 78, 76,
    71, 66, 62, 59, 56, 52, 48, 45, 49, 55, 62, 68, 70, 65, 57, 49,
    41, 34, 29, 25, 22, 19, 17, 15, 13, 12, 10, 9, 7, 6, 5, 5,
    4, 3, 3, 2, 2, 2, 1, 1, 1, 2, 3, 3, 2, 2, 1, 1,
  ],
}

export function Example() {
  const [levels, setLevels] = useState<HistogramLevels>({
    black: 12,
    gamma: 1.08,
    white: 242,
  })

  return (
    <Histogram
      label="Exposure levels"
      data={sampleData}
      value={levels}
      onValueChange={setLevels}
    />
  )
}
```

Use `Histogram` inside color-grading, photo or video inspectors. By default the plot stays monochrome, distinguishing RGB channels by stroke style and opacity; pass `colored` when channel color coding helps the operator.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the levels control group and header title. |
| `data` | `HistogramData` | Required | Numeric bin arrays with required `luminance` and optional `red`, `green` and `blue` channels. |
| `value` | `HistogramLevels` | — | Controlled levels object (`{ black, gamma, white }`) clamped so `0 <= black < white <= 255` and `0.10 <= gamma <= 9.99`. |
| `defaultValue` | `HistogramLevels` | `{ black: 0, gamma: 1, white: 255 }` | Initial uncontrolled levels. |
| `onValueChange` | `(value: HistogramLevels) => void` | — | Called continuously while dragging or stepping any level handle. |
| `channel` | `HistogramChannel` | — | Controlled active channel (`'rgb' \| 'luminance' \| 'red' \| 'green' \| 'blue'`). |
| `defaultChannel` | `HistogramChannel` | `'rgb'` when RGB data exists, else `'luminance'` | Initial uncontrolled channel selection. |
| `onChannelChange` | `(channel: HistogramChannel) => void` | — | Called when the active channel changes. |
| `colored` | `boolean` | `false` | Enables opt-in channel tinting for red, green and blue curves. |
| `disabled` | `boolean` | `false` | Blocks pointer drags, keyboard stepping and channel switching. |

## Keyboard and accessibility

When RGB data is present, the channel selector exposes `role="radiogroup"` with roving focus across `RGB`, `Luma`, `R`, `G` and `B` using ArrowLeft, ArrowRight, Home and End. Each level handle (`Black point`, `Midtone gamma`, `White point`) exposes `role="slider"` with live `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-valuetext`. Use ArrowLeft and ArrowRight (or ArrowUp and ArrowDown) to step Black and White by `1` (or `10` with Shift, PageUp or PageDown) and Midtone gamma by `0.05` (or `0.25` with Shift, PageUp or PageDown; Left/Up/PageUp raises gamma and Right/Down/PageDown lowers it). Press Home or End to reach the handle's clamped limit, Enter on Midtone gamma to return to `1.00`, or activate the Reset button to restore `0`, `1.00` and `255`. Reaching a boundary announces the limit once in a polite live region.

## Motion

Dragged handles, clipped shadow/highlight veils, vertical guide lines and tabular readouts update on every pointer move without easing or blur. Clicking anywhere along the bottom tonal rail grabs and tracks the nearest handle immediately. Pushing against a range boundary nudges the tonal ramp 3 px toward the wall once over 240 ms while keeping the handle under the pointer and briefly pops the readout. Reduced motion via the system preference or `data-motion="reduced"` removes boundary nudges, handle hover scale and press transitions while keeping live updates intact.

## Related

[Curve editor](/components/curve-editor) · [Range slider](/components/range-slider) · [Area chart](/components/area-chart)
