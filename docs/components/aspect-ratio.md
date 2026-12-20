# Aspect ratio

Choose a crop by comparing its proportions.

## Usage

```tsx
import { AspectRatio } from '@desolium/iris'

export function Example() {
  return <AspectRatio label="Crop" options={['1:1', '3:2', '16:9', '4:5']} defaultValue="3:2" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the radio group. |
| `value` | `string` | — | Controlled selection. |
| `defaultValue` | `string` | First option | Initial uncontrolled value. |
| `onValueChange` | `(value: string) => void` | — | Receives the chosen ratio string. |
| `options` | `readonly string[]` | Required | Width and height pairs such as `16:9`. |
| `disabled` | `boolean` | `false` | Blocks changes. |

## Keyboard and accessibility

The choices form a `radiogroup` with roving focus on the selected ratio. Use Left, Right, Up or Down arrows to cycle through ratios (respecting right-to-left horizontal order), and Home or End to jump to the first or last option.

## Motion

Each miniature proportion frame stays optically centered inside its fixed button target while press feedback softens and compresses the inner label on contact. Reduced motion disables press blur and scaling while preserving selection feedback.

## Related

[Alignment grid](/components/alignment-grid) · [Comparison](/components/comparison)
