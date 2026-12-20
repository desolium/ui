# Settings list

Arrange preferences in a single panel of rows with a clear label, optional description and one control or navigation action.

## Usage

```tsx
import { useState } from 'react'
import { Select, SettingsList, Switch } from '@desolium/iris'

const views = [
  { value: 'list', label: 'List' },
  { value: 'board', label: 'Board' },
  { value: 'grid', label: 'Grid' },
]

export function Example() {
  const [autoSave, setAutoSave] = useState(true)
  const [view, setView] = useState('list')
  const [keymap, setKeymap] = useState<'Standard' | 'Vim'>('Standard')

  return (
    <SettingsList
      label="Preferences"
      items={[
        {
          id: 'autosave',
          label: 'Auto-save',
          description: 'Save changes in the background.',
          control: <Switch label="Auto-save" checked={autoSave} onCheckedChange={setAutoSave} />,
        },
        {
          id: 'view',
          label: 'Default view',
          description: 'Layout for new projects.',
          control: <Select label="Default view" value={view} onValueChange={setView} options={views} />,
        },
        {
          id: 'shortcuts',
          label: 'Shortcuts',
          value: keymap,
          onSelect: () => setKeymap((current) => (current === 'Standard' ? 'Vim' : 'Standard')),
        },
      ]}
    />
  )
}
```

Put one control at the end of a row, or pass `onSelect` with `value` to turn the whole row into a button with a chevron. For a custom input or button that needs to take its accessible name from the row, pass a function to `control` and forward `labelledBy` and `describedBy` to `aria-labelledby` and `aria-describedby`. Wide controls such as `SegmentedControl` move below the text automatically when the panel is narrow. Keep all rows inside one panel rather than nesting panels inside rows.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Panel heading and accessible group name. |
| `hideLabel` | `boolean` | `false` | Keeps the label for assistive tech only, when a heading already shows it. |
| `description` | `string` | — | Optional supporting text below the panel heading. |
| `items` | `readonly SettingsListItem[]` | Required | Rows rendered inside the panel, separated by hairlines. Each item accepts `id`, `label`, optional `description`, `icon`, `control` (`ReactNode` or `(ids: { labelledBy: string; describedBy?: string }) => ReactNode`), `onSelect`, `value`, `disabled` and `danger`. |
| `footer` | `ReactNode` | — | Optional footer content shown below a bottom hairline. |
| `plain` | `boolean` | `false` | Drops the frame and background for content that already sits on a panel. |

## Keyboard and accessibility

The panel renders as a labeled group (`role="group"`) linked to its heading and optional description, containing a list of preference rows. Tab moves through each row's control or full-width action button in document order. Action rows created with `onSelect` render as native buttons activated with Enter or Space, exposing their label, optional description and current `value` as button content, with a misty focus edge. Control rows pass `labelledBy` and `describedBy` through the function form of `control`, and visually hide the duplicate text label of a `Switch` while keeping its accessible name intact. Disabled rows dim once without double-dimming disabled children and mark the control slot `inert`. Danger rows tint only the labeled heading, icon and action hover with `--iris-failed`.

## Motion

The panel stays still at rest. Hovering or focusing an action row raises a subtle radial wash across the row and nudges the chevron 2 px along the reading direction, reversing in RTL layouts. Pressing an action row softly compresses and blurs its inner content while keeping the button bounds fixed. Reduced motion disables the chevron travel, press blur and transitions.

## Related

[Switch](/components/switch) · [Select](/components/select) · [Segmented control](/components/segmented-control) · [Property list](/components/property-list)
