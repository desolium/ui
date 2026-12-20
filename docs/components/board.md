# Board

Organize cards across columns and reorder them by pointer or keyboard.

## Usage

```tsx
import { Board, type BoardCard, type BoardColumn } from '@desolium/iris'

const columns: BoardColumn[] = [
  { id: 'todo', label: 'To do' },
  { id: 'review', label: 'Review', limit: 2 },
  { id: 'done', label: 'Done', tone: 'positive' },
]

const defaultCards: BoardCard[] = [
  { id: 'notes', column: 'todo', title: 'Release notes', meta: 'Due Tue', tone: 'caution' },
  { id: 'icons', column: 'todo', title: 'Export icons', meta: 'Assets' },
  { id: 'guide', column: 'review', title: 'Update guide', meta: 'Docs' },
  { id: 'audit', column: 'done', title: 'Check contrast', meta: 'QA' },
]

export function Example() {
  return <Board label="Release tasks" columns={columns} defaultCards={defaultCards} />
}
```

Array order in `cards` determines card order within each column. Column headers show the card count, or `count/limit` when a column sets a `limit`. Columns scroll horizontally inside the board when they do not fit the available width. A column is at least 140 px wide; set `--ir-board-column` on the board to change that. Pass an optional `tone` (`'info' | 'positive' | 'caution' | 'critical'`) on a column to color a small mark beside its label, or on a card to color its icon or a small mark while keeping text neutral.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the board region. |
| `columns` | `readonly BoardColumn[]` | Required | Columns with `{ id, label, limit?, tone? }`. |
| `cards` | `readonly BoardCard[]` | — | Controlled cards with `{ id, column, title, meta?, icon?, tone? }`. |
| `defaultCards` | `readonly BoardCard[]` | `[]` | Initial cards for uncontrolled usage. |
| `onCardsChange` | `(cards: BoardCard[]) => void` | — | Receives the updated card array when a card moves. |
| `onOpen` | `(id: string) => void` | — | Called when a card is clicked without dragging or activated with Enter. |
| `disabled` | `boolean` | `false` | Blocks opening and reordering cards. |

## Keyboard and accessibility

The board renders as a named region containing labelled column sections and ordered lists of cards. Tab moves between cards, and Enter opens a card when `onOpen` is provided. Press Space on a focused card to pick it up, use Up and Down arrows (or Home and End) to move within a column, and use Left and Right arrows (respecting right-to-left layouts) to move across columns. Press Space again to drop the card or Escape to return it to its starting slot. Focus stays on the moving card across column boundaries, and a polite live region announces pickup, every move with column name and position, drop and cancellation. On touch screens, a short long press starts dragging so normal scrolling remains available.

## Motion

During a pointer drag, the lifted card follows the pointer directly with no transition while a dashed slot marks the landing position and edges auto-scroll as needed. Neighbouring cards shift smoothly into their new positions over 200 ms using `var(--iris-ease)` and reverse seamlessly mid-flight. With `data-motion="reduced"` or `prefers-reduced-motion: reduce`, neighbouring cards snap into place immediately without travel or press blur.

## Related

[Item list](/components/item-list) · [Event calendar](/components/event-calendar)
