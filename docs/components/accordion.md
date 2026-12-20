# Accordion

Expand one section at a time to read its details.

## Usage

```tsx
import { Accordion } from '@desolium/iris'

export function Example() {
  return (
    <Accordion
      items={[
        {
          label: 'Keyboard controls',
          value: 'keys',
          content: (
            <>
              Press <kbd className="ir-key">Enter</kbd> or{' '}
              <kbd className="ir-key">Space</kbd> to toggle a heading.
            </>
          ),
        },
        {
          label: 'Motion preference',
          value: 'motion',
          content: 'The panel opens instantly when reduced motion is active.',
        },
      ]}
    />
  )
}
```

Start collapsed unless one answer is essential. The active key can be controlled. A closed accordion uses the empty string.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `items` | `readonly TabItem[]` | Required | Each item takes a unique value, label, content and optional disabled flag. |
| `value` | `string` | — | Controlled selection. |
| `defaultValue` | `string` | All closed | Initial selection in uncontrolled mode. |
| `onValueChange` | `(value: string) => void` | — | Receives the selected value. |
| `collapsible` | `boolean` | true | Allow closing the open item. |
| `disabled` | `boolean` | false | Blocks toggling every section in the accordion. |

## Keyboard and accessibility

Enter or Space toggles a heading. Up and Down move between headings. Home and End reach the first and last enabled headings. When `collapsible` is false, the open heading is marked `aria-disabled="true"` and ignores repeated presses. Keep other interactive elements inside the content region.

## Motion

A press softens the heading and its icon. The plus folds into a minus as the section expands over 200 ms. New text sharpens over 120 ms. Reversing mid-transition continues from the current height and opacity. Editable content stays sharp. Reduced motion opens and closes the section immediately.

## Related

[Tabs](/components/tabs) · [Popover](/components/popover)
