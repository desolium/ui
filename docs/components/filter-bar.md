# Filter bar

Narrow a collection with active filter chips that read like short sentences.

## Usage

```tsx
import { useState } from 'react'
import { CircleDot, Flag } from 'lucide-react'
import { FilterBar, type FilterField, type FilterRule } from '@desolium/iris'

const tasks = [
  { id: '1', title: 'Audit focus order', status: 'open', priority: 'high' },
  { id: '2', title: 'Update spacing tokens', status: 'review', priority: 'medium' },
  { id: '3', title: 'Verify Safari popovers', status: 'open', priority: 'high' },
  { id: '4', title: 'Publish release notes', status: 'done', priority: 'low' },
] as const

const fields: FilterField[] = [
  {
    value: 'status',
    label: 'Status',
    icon: <CircleDot size={14} />,
    options: [
      { value: 'open', label: 'Open' },
      { value: 'review', label: 'Review' },
      { value: 'done', label: 'Done' },
    ],
  },
  {
    value: 'priority',
    label: 'Priority',
    icon: <Flag size={14} />,
    options: [
      { value: 'high', label: 'High' },
      { value: 'medium', label: 'Medium' },
      { value: 'low', label: 'Low' },
    ],
  },
]

const labelOf = (fieldValue: string, optionValue: string) =>
  fields.find((f) => f.value === fieldValue)?.options.find((o) => o.value === optionValue)?.label ?? optionValue

export function Example() {
  const [filters, setFilters] = useState<FilterRule[]>([
    { field: 'status', operator: 'is', values: ['open', 'review'] },
  ])

  const matching = tasks.filter((task) =>
    filters.every((rule) => {
      const value = rule.field === 'status' ? task.status : task.priority
      const hit = rule.values.includes(value)
      return rule.operator === 'is' ? hit : !hit
    })
  )

  return (
    <div className="iris ir-stack" style={{ gap: 8 }}>
      <FilterBar
        label="Task filters"
        fields={fields}
        value={filters}
        onValueChange={setFilters}
        results={matching.length}
      />
      <div
        style={{
          border: '1px solid var(--iris-line)',
          borderRadius: 'var(--iris-control)',
          background: 'var(--iris-layer)',
          overflow: 'hidden',
        }}
      >
        {matching.length === 0 ? (
          <div style={{ padding: '12px', fontSize: 13, color: 'var(--iris-muted)', textAlign: 'center' }}>
            No matching tasks
          </div>
        ) : (
          matching.map((task, index) => (
            <div
              key={task.id}
              className="ir-row"
              style={{
                padding: '6px 12px',
                fontSize: 12.5,
                borderTop: index > 0 ? '1px solid var(--iris-line)' : undefined,
              }}
            >
              <span className="ir-cut" style={{ color: 'var(--iris-body)' }}>
                {task.title}
              </span>
              <span className="ir-value">
                {labelOf('status', task.status)} · {labelOf('priority', task.priority)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
```

Each active filter appears as a single chip with a field name, an operator button (`is` or `is not`), a values button and a remove button. Press **Add filter** to choose a field and toggle one or more values inside one popover, or press an existing chip's values to adjust it directly. When two or more filters are active, **Clear** removes them all at once.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the filter bar group. |
| `fields` | `readonly FilterField[]` | Required | Available fields with unique `value`, `label`, optional `icon` and `options` (`{ value, label }[]`). |
| `value` | `FilterRule[]` | — | Controlled list of active rules (`{ field, operator, values }`). |
| `defaultValue` | `FilterRule[]` | `[]` | Initial active rules when uncontrolled. |
| `onValueChange` | `(value: FilterRule[]) => void` | — | Receives the updated rule list after adding, toggling, flipping or removing filters. |
| `results` | `number` | — | Matching item count displayed with tabular numerals and announced politely. |
| `disabled` | `boolean` | `false` | Blocks adding, editing, flipping, removing and clearing filters. |

## Keyboard and accessibility

Tab moves across each chip's operator button, values button and remove button, then to **Add filter** and **Clear** when two or more filters are active. Activate **Add filter** with Enter or Space to open the fields list; use Up, Down, Home and End to move among fields, and Enter, Space or Right arrow (Left in right-to-left layouts) to step into that field's options. Inside an options list, press Enter or Space on any checkbox row to toggle a value, press Left arrow (Right in right-to-left layouts) or activate **Back** to return to the fields list, and press Escape to close the popover and return focus to its trigger. Pressing a chip's operator flips between `is` and `is not` without moving focus. Removing a chip announces the change politely and moves focus to the next chip, or to **Add filter** when no chip follows; **Clear** returns focus to **Add filter**. Long or three-plus value lists collapse to a count such as `3 selected` while keeping all chosen labels in the button's accessible name.

## Motion

Popovers resolve from 6 px of blur over 220 ms and finish entrance immediately as soon as pointer or keyboard input begins. Navigating between the fields and options steps resolves the incoming list over 120 ms, flipping an operator resolves the updated word in place without changing the width of its chip, and newly added chips soften briefly as they appear. Pressing any button compresses its inner label or icon inside a fixed target. Reduced motion disables entrance blur, step resolves, check traces, icon rotation and press scaling.

## Related

[Search field](/components/search-field) · [Multi select](/components/multi-select) · [Data table](/components/data-table)
