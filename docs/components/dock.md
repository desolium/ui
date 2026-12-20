# Dock

Launch tools from a compact bar that grows under the pointer.

## Usage

```tsx
import { Download, Layers, MousePointer2, Paintbrush, PenTool, Type } from 'lucide-react'
import { Dock } from '@desolium/iris'

export function Example() {
  return (
    <Dock
      label="Studio tools"
      defaultValue="select"
      items={[
        { value: 'select', label: 'Select', icon: <MousePointer2 size={17} /> },
        { value: 'brush', label: 'Brush', icon: <Paintbrush size={17} /> },
        { value: 'pen', label: 'Pen', icon: <PenTool size={17} /> },
        { value: 'type', label: 'Type', icon: <Type size={17} /> },
        { value: 'layers', label: 'Layers', icon: <Layers size={17} />, badge: 3 },
        { value: 'export', label: 'Export', icon: <Download size={17} /> },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the dock toolbar. |
| `items` | `readonly DockItem[]` | Required | Tools with `value`, `label`, `icon`, optional numeric `badge` and optional `disabled` flag. |
| `value` | `string` | — | Controlled active tool value. |
| `defaultValue` | `string` | First enabled item | Initial active tool when uncontrolled. |
| `onValueChange` | `(value: string) => void` | — | Called when a tool is activated. |
| `magnify` | `number` | 1.35 | Maximum icon scale under the pointer. Set to `1` to disable magnification. |

## Keyboard and accessibility

Tab reaches the dock as a single stop using roving focus. Left and Right arrows move between enabled tools (respecting right-to-left layouts), and Home and End jump to the first and last enabled tool. Enter or Space activates the focused tool and marks it with `aria-pressed` and a subtle indicator dot. Each tool shows its label above on pointer hover and keyboard focus (without sticking after touch taps), and numeric badges are exposed via `aria-describedby`.

## Motion

Mouse and pen pointers scale nearby tool faces directly from pointer distance without re-rendering or changing the bar's height or button hit targets. Leaving the bar settles all faces back to rest over 200 ms. Pressing a tool softens its icon while the button target stays fixed. Touch input, `magnify={1}` and reduced motion disable magnification completely.

## Related

[Toolbar](/components/toolbar) · [Tooltip](/components/tooltip)
