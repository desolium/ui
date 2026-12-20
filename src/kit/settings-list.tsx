import { useId, type ReactNode } from 'react'
import ChevronRight from 'lucide-react/icons/chevron-right'
import { pressFeedback } from './press'

export interface SettingsListControlIds {
  labelledBy: string
  describedBy?: string
}

export interface SettingsListItem {
  id: string
  label: string
  description?: string
  icon?: ReactNode
  control?: ReactNode | ((ids: SettingsListControlIds) => ReactNode)
  onSelect?: () => void
  value?: string
  disabled?: boolean
  danger?: boolean
}

export interface SettingsListProps {
  label: string
  /** Keep the name for assistive tech only, when a heading already shows it. */
  hideLabel?: boolean
  description?: string
  items: readonly SettingsListItem[]
  footer?: ReactNode
  /** Drop the frame and background, for content that already sits on a panel. */
  plain?: boolean
}

export function SettingsList({ label, hideLabel, description, items = [], footer, plain }: SettingsListProps) {
  const baseId = useId()
  const titleId = `${baseId}-title`
  const descId = description ? `${baseId}-desc` : undefined
  const hasFooter = footer !== undefined && footer !== null && footer !== false
  const headless = Boolean(hideLabel && !descId)

  return (
    <div
      className="iris ir-settings-list"
      data-plain={plain || undefined}
      data-headless={headless || undefined}
      role="group"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      {headless ? (
        <span id={titleId} className="ir-sr">
          {label}
        </span>
      ) : (
        <div className="ir-settings-list-head">
          <span id={titleId} className={hideLabel ? 'ir-sr' : 'ir-settings-list-title'}>
            {label}
          </span>
          {descId && (
            <span id={descId} className="ir-settings-list-subtitle">
              {description}
            </span>
          )}
        </div>
      )}

      {items.length > 0 && (
        <ul className="ir-settings-list-items" aria-labelledby={titleId}>
          {items.map((item, index) => {
            const labelId = `${baseId}-l-${index}`
            const itemDescId = item.description ? `${baseId}-d-${index}` : undefined
            const valueId = item.value !== undefined && item.value !== '' ? `${baseId}-v-${index}` : undefined
            const hasControl = item.control !== undefined && item.control !== null && item.control !== false
            const isAction = !hasControl && typeof item.onSelect === 'function'

            const start = (
              <span className="ir-settings-list-start">
                {item.icon && (
                  <span className="ir-settings-list-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="ir-settings-list-copy">
                  <span id={labelId} className="ir-settings-list-label">
                    {item.label}
                  </span>
                  {itemDescId && (
                    <>
                      {' '}
                      <span id={itemDescId} className="ir-settings-list-desc">
                        {item.description}
                      </span>
                    </>
                  )}
                </span>
              </span>
            )

            return (
              <li
                key={item.id}
                className="ir-settings-list-item"
                data-disabled={item.disabled || undefined}
                data-danger={item.danger || undefined}
              >
                {isAction ? (
                  <button
                    type="button"
                    {...pressFeedback}
                    className="ir-settings-list-trigger"
                    disabled={item.disabled}
                    onClick={item.onSelect}
                  >
                    <span
                      className="ir-contact ir-settings-list-row ir-settings-list-row-action"
                      data-has-desc={Boolean(itemDescId) || undefined}
                    >
                      {start}
                      {valueId ? ' ' : null}
                      <span className="ir-settings-list-action">
                        {valueId && (
                          <span id={valueId} className="ir-settings-list-value">
                            {item.value}
                          </span>
                        )}
                        <ChevronRight size={16} className="ir-settings-list-chevron" aria-hidden="true" />
                      </span>
                    </span>
                  </button>
                ) : (
                  <div
                    className="ir-settings-list-row"
                    data-has-desc={Boolean(itemDescId) || undefined}
                  >
                    {start}
                    {hasControl ? (
                      <div
                        className="ir-settings-list-control"
                        inert={item.disabled || undefined}
                      >
                        {typeof item.control === 'function'
                          ? item.control({ labelledBy: labelId, describedBy: itemDescId })
                          : item.control}
                      </div>
                    ) : valueId ? (
                      <span id={valueId} className="ir-settings-list-value">
                        {item.value}
                      </span>
                    ) : null}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {hasFooter && <div className="ir-settings-list-footer">{footer}</div>}
    </div>
  )
}
