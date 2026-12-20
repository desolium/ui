import type { ReactNode } from 'react'

export interface EmptyStateProps {
  title: string
  description?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  size?: 'default' | 'compact'
  headingLevel?: 2 | 3 | 4
  bordered?: boolean
}

export function EmptyState({
  title,
  description,
  icon,
  actions,
  size = 'default',
  headingLevel = 3,
  bordered = false,
}: EmptyStateProps) {
  const level = headingLevel === 2 || headingLevel === 4 ? headingLevel : 3
  const Heading = `h${level}` as const
  const hasDescription =
    description !== undefined && description !== null && description !== false && description !== ''
  return (
    <div
      className="iris ir-empty-state"
      data-size={size}
      data-bordered={bordered || undefined}
    >
      <div className="ir-empty-state-plate" aria-hidden="true">
        <span className="ir-empty-state-mist" />
        <span className="ir-empty-state-mark">
          {icon ?? <span className="ir-empty-state-slot" />}
        </span>
      </div>
      <div className="ir-empty-state-copy">
        <Heading className="ir-empty-state-title">{title}</Heading>
        {hasDescription && <p className="ir-empty-state-description">{description}</p>}
      </div>
      {actions && <div className="ir-empty-state-actions">{actions}</div>}
    </div>
  )
}
