# Empty state

Explain an empty view and offer the next step.

## Usage

```tsx
import { useEffect, useRef, useState } from 'react'
import { Folder, FolderPlus, Plus, RotateCcw } from 'lucide-react'
import { Badge, Button, EmptyState } from '@desolium/iris'

interface Project {
  name: string
  detail: string
}

export function Example() {
  const [project, setProject] = useState<Project | null>(null)
  const interacted = useRef(false)
  const createRef = useRef<HTMLButtonElement>(null)
  const resetRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!interacted.current) return
    if (project) resetRef.current?.focus()
    else createRef.current?.focus()
  }, [project])

  function open(next: Project | null) {
    interacted.current = true
    setProject(next)
  }

  if (project) {
    return (
      <div
        className="iris ir-change"
        style={{
          display: 'grid',
          gap: 12,
          width: '100%',
          padding: 16,
          border: '1px solid var(--iris-edge)',
          borderRadius: 'var(--iris-surface)',
          background: 'var(--iris-layer)',
        }}
      >
        <div className="ir-row">
          <span className="ir-label">
            <Folder size={16} aria-hidden />
            <strong style={{ fontWeight: 550 }}>{project.name}</strong>
          </span>
          <Badge status="ready" />
        </div>
        <p className="ir-muted" style={{ margin: 0, fontSize: 13, lineHeight: '18px' }}>
          {project.detail}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <Button ref={resetRef} size="small" onClick={() => open(null)}>
            <RotateCcw size={14} />
            Back to empty
          </Button>
        </div>
      </div>
    )
  }

  return (
    <EmptyState
      icon={<FolderPlus size={18} />}
      title="No projects yet"
      description="Create a blank workspace or import an archive."
      actions={
        <>
          <Button
            ref={createRef}
            variant="primary"
            size="small"
            onClick={() => open({ name: 'Orbit', detail: 'Blank workspace · Created just now' })}
          >
            <Plus size={15} />
            New project
          </Button>
          <Button
            size="small"
            onClick={() => open({ name: 'Studio archive', detail: '12 assets · Imported from backup' })}
          >
            Import
          </Button>
        </>
      }
    />
  )
}
```

Use `bordered` when the empty state occupies a standalone panel rather than an already framed container. Switch to `size="compact"` inside sidebars, drawers or narrow columns.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `title` | `string` | Required | Heading that explains what is missing. |
| `description` | `ReactNode` | — | Short guidance displayed under the heading. |
| `icon` | `ReactNode` | — | Graphic centered inside the layered icon plate. |
| `actions` | `ReactNode` | — | Primary and secondary actions that wrap cleanly across narrow widths. |
| `size` | `'default' \| 'compact'` | `'default'` | Adjusts padding, spacing, plate dimensions and title size. |
| `headingLevel` | `2 \| 3 \| 4` | `3` | Sets the semantic HTML heading element used for the title. |
| `bordered` | `boolean` | `false` | Adds a dashed outline and surface padding around the region. |

## Keyboard and accessibility

Match `headingLevel` to the surrounding document outline so screen-reader navigation stays consistent. The layered icon plate is marked `aria-hidden="true"` so only the heading, description and actions are read. Tab moves directly to the action buttons in order. When an action populates the view and removes the empty state, move focus to the new content or its recovery control as shown in the example.

## Motion

`EmptyState` is still at rest with no ambient animation or resting blur. A static low-contrast radial mist sits behind the layered icon plate and gently brightens as the outlines separate slightly when an action is hovered or focused. Action buttons provide their own press feedback, and reduced motion disables all transitions and blur.

## Related

[Callout](/components/callout) · [Skeleton](/components/skeleton) · [Notification list](/components/notification-list)
