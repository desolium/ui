# Tabs

Move between related panels in the same space.

## Usage

```tsx
import { Box, Check, GitBranch } from 'lucide-react'
import { Tabs } from '@desolium/iris'

export function Example() {
  return (
    <Tabs
      label="Task status"
      items={[
        {
          label: 'Overview',
          value: 'all',
          content: (
            <div className="ir-row">
              <span className="ir-label">
                <Box size={16} />3 builds this week
              </span>
              <span className="ir-value">#284</span>
            </div>
          ),
        },
        {
          label: 'Branches',
          value: 'branches',
          content: (
            <div className="ir-row">
              <span className="ir-label">
                <GitBranch size={16} />
                main · release
              </span>
              <span className="ir-value">2 active</span>
            </div>
          ),
        },
        {
          label: 'Activity',
          value: 'activity',
          content: (
            <div className="ir-row">
              <span className="ir-label">
                <Check size={16} />
                Build #284 ready
              </span>
              <span className="ir-value">02:16</span>
            </div>
          ),
        },
      ]}
    />
  )
}
```

The first enabled tab opens by default. Keep expensive content outside a panel if it must survive unmounting. Use a segmented control for changing a mode within one view.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the tablist. |
| `items` | `readonly TabItem[]` | Required | Each item takes a unique value, label, content and optional disabled flag. |
| `value` | `string` | — | Controlled selection. |
| `defaultValue` | `string` | First enabled tab | Initial selection in uncontrolled mode. |
| `onValueChange` | `(value: string) => void` | — | Receives the selected value. |
| `fit` | `boolean` | `false` | Hugs the labels and aligns them to the start. A narrow parent scrolls them and keeps the selected tab in view. |
| `leading` | `ReactNode` | — | Content before the tabs on the same row, such as a page title. |
| `trailing` | `ReactNode` | — | Content after the tabs on the same row, such as filters that apply to every panel. |

## Keyboard and accessibility

Tab enters the selected tab. Left and Right move focus and selection together in reading order (including inherited right-to-left layouts), skipping disabled tabs and wrapping at the ends. Home and End reach the first and last enabled tab. Press Tab again to move focus into the active panel.

## Motion

Pressing a tab softens its label while the mist behind a focused tab stays still. The underline softens in motion and slides to the active column over 200 ms. Repeated arrow keys redirect it immediately. A new panel resolves over 120 ms, with editable panels ready immediately. Reduced motion shows the new selection and panel in one frame.

## Related

[Segmented control](/components/segmented-control) · [Accordion](/components/accordion)
