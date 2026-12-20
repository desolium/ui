# Comparison

Reveal two treatments of the same subject with a divider.

## Usage

```tsx
import { Comparison } from '@desolium/iris'

export function Example() {
  const art = (blur: number) => (
    <div
      style={{
        height: 120,
        display: 'grid',
        placeItems: 'center',
        background: '#242429',
        color: 'white',
      }}
    >
      <span style={{ font: 'italic 64px Georgia', filter: 'blur(' + blur + 'px)' }}>Iris</span>
    </div>
  )
  return <Comparison label="Focus" before={art(4)} after={art(0)} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the comparison slider. |
| `value` | `number` | — | Divider position as a percentage from 0 to 100. |
| `defaultValue` | `number` | `50` | Initial uncontrolled value. |
| `onValueChange` | `(value: number) => void` | — | Receives the next percentage. |
| `before` | `ReactNode` | Required | Subject revealed on the left side of the divider. |
| `after` | `ReactNode` | Required | Subject revealed on the right side of the divider. |
| `disabled` | `boolean` | `false` | Blocks dragging and keyboard changes. |

## Keyboard and accessibility

Focus the hidden range input to move the divider in 1% steps with the arrow keys, take larger jumps with PageUp and PageDown, or expose either full treatment with Home and End. Screen readers announce the revealed percentage through `aria-valuetext`.

## Motion

Pointer capture drives the clip mask, divider line and handle directly on every pointer move while both treatments remain pixel-registered. Dragging or keyboard focus raises a quiet misty border halo around the frame; reduced motion disables hover transitions without altering scrubbing.

## Related

[Aspect ratio](/components/aspect-ratio) · [Waveform](/components/waveform)
