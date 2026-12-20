# Breadcrumbs

Show the path to the current page and link to its parents.

## Usage

```tsx
import { Folder } from 'lucide-react'
import { Breadcrumbs } from '@desolium/iris'

export function Example() {
  return (
    <div className="iris ir-label" style={{ justifyContent: 'center' }}>
      <Folder size={16} className="ir-muted" aria-hidden />
      <Breadcrumbs
        items={[
          { label: 'Iris', href: '/' },
          { label: 'Library', href: '/components' },
          { label: 'Navigation' },
        ]}
      />
    </div>
  )
}
```

Include links for ancestors with real destinations. The last item represents the current page. Keep the path short on narrow screens.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `items` | `readonly BreadcrumbItem[]` | Required | Ordered `{ label, href?, onClick? }` trail from root to the current page. |
| `label` | `string` | Breadcrumbs | Navigation landmark name. |

## Keyboard and accessibility

Renders a named navigation landmark containing an ordered list. Tab visits links in path order, and Enter follows an ancestor link or runs its `onClick` handler. The last item has `aria-current="page"` and remains plain text. Separators are decorative (`aria-hidden`) and mirror automatically in right-to-left layouts. Name separate breadcrumb regions differently.

## Motion

Hover or focus draws a line under a link and nudges the following chevron in the reading direction. A press softens the label without moving the link or the mist behind it on focus. Reduced motion disables the underline draw, chevron nudge and press blur.

## Related

[Tabs](/components/tabs) · [Command menu](/components/command-menu)
