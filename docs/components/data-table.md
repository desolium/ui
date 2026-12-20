# Data table

Sort a small collection by text or numeric columns.

## Usage

```tsx
import { DataTable } from '@desolium/iris'

export function Example() {
  return (
    <DataTable
      label="Assets"
      columns={[
        { key: 'file', label: 'File' },
        { key: 'size', label: 'KB', numeric: true },
      ]}
      rows={[
        { file: 'Iris.svg', size: 12 },
        { file: 'Ridge.jpg', size: 354 },
        { file: 'Mist.png', size: 128 },
      ]}
    />
  )
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the table. |
| `columns` | `readonly { key: string; label: string; numeric?: boolean }[]` | Required | Column definitions with optional right-aligned numeric sorting. |
| `rows` | `readonly Record<string, string \| number>[]` | Required | Row records keyed by column `key`. |
| `defaultSort` | `string` | — | Initial column key sorted ascending on mount. |

## Keyboard and accessibility

Each column header renders a `<th scope="col">` containing a focusable button and announces its state via `aria-sort` (`none`, `ascending` or `descending`). Tab to any column header and press Enter or Space to sort ascending, then activate it again to reverse to descending. A polite live region announces the active sort column and direction after each sort. Decorative sort icons are hidden from assistive technology, and the scroll wrapper leaves clearance so header focus edges stay unclipped.

## Motion

The table stays still on initial render. Sorting up to 30 visible rows glides each moved row from its previous position into its new order over 220 ms while the active sort icon gives a small pop and the header stays steady; larger visible tables update in one frame. Rapidly reversing a sort continues smoothly from each row's current position. Reduced motion applies the new order immediately without movement.

## Related

[Area chart](/components/area-chart) · [Stat card](/components/stat-card) · [Bar chart](/components/bar-chart)
