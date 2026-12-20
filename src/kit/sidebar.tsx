import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import * as Tooltip from 'radix-ui/tooltip'
import PanelLeftClose from 'lucide-react/icons/panel-left-close'
import PanelLeftOpen from 'lucide-react/icons/panel-left-open'
import { pressFeedback } from './press'
import { useValue, type ValueProps } from './shared'

export interface SidebarItem {
  value: string
  label: string
  icon?: ReactNode
  count?: number
  disabled?: boolean
  href?: string
  /** A key hint at the end of the row. */
  shortcut?: string
  /** Run an action and leave the current page selected, such as opening search. */
  onSelect?: () => void
}

export interface SidebarSection {
  label?: string
  items: readonly SidebarItem[]
}

export interface SidebarProps extends ValueProps<string> {
  label: string
  sections: readonly SidebarSection[]
  collapsed?: boolean
  defaultCollapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  header?: ReactNode
  footer?: ReactNode
  /** Replaces the footer in the folded rail. Without it the footer hides. */
  collapsedFooter?: ReactNode
}

function firstEnabledValue(sections: readonly SidebarSection[]) {
  for (const section of sections) {
    for (const item of section.items) {
      if (!item.disabled) return item.value
    }
  }
  return ''
}

export function Sidebar({
  label,
  sections = [],
  collapsed,
  defaultCollapsed,
  onCollapsedChange,
  header,
  footer,
  collapsedFooter,
  ...valueProps
}: SidebarProps) {
  const id = useId()
  const rootRef = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const [active, setActive] = useValue(valueProps, firstEnabledValue(sections))
  const [isCollapsed, setCollapsed] = useValue<boolean>(
    { value: collapsed, defaultValue: defaultCollapsed, onValueChange: onCollapsedChange },
    false
  )
  const [toggled, setToggled] = useState(false)
  const [rtl, setRtl] = useState(false)
  const prevCollapsedRef = useRef(isCollapsed)

  useEffect(() => {
    if (prevCollapsedRef.current !== isCollapsed) {
      prevCollapsedRef.current = isCollapsed
      setToggled(true)
    }
  }, [isCollapsed])

  function syncDirection() {
    const el = rootRef.current
    if (!el) return
    const nextRtl = el.matches(':dir(rtl)')
    setRtl((prev) => (prev === nextRtl ? prev : nextRtl))
  }

  function toggleCollapsed() {
    setToggled(true)
    setCollapsed(!isCollapsed)
  }

  function onNavKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const nav = navRef.current
    if (!nav) return
    const items = Array.from(
      nav.querySelectorAll<HTMLElement>('[data-sidebar-item]:not(:disabled):not([aria-disabled="true"])')
    )
    if (!items.length) return
    const index = items.indexOf(event.target as HTMLElement)
    if (index < 0) return
    event.preventDefault()
    const next =
      event.key === 'Home'
        ? items[0]
        : event.key === 'End'
          ? items[items.length - 1]
          : items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
    next.focus()
  }

  const toggleLabel = isCollapsed ? `Expand ${label}` : `Collapse ${label}`
  const tipSide = rtl ? 'left' : 'right'

  return (
    <Tooltip.Provider delayDuration={200} skipDelayDuration={300}>
      <aside
        ref={rootRef}
        className="iris ir-sidebar"
        data-collapsed={isCollapsed ? 'true' : undefined}
        data-toggled={toggled ? 'true' : undefined}
        onPointerEnter={syncDirection}
        onFocusCapture={syncDirection}
      >
        <div className="ir-sidebar-head">
          {header !== undefined && (
            <div
              className="ir-sidebar-header"
              aria-hidden={isCollapsed || undefined}
              inert={isCollapsed || undefined}
            >
              {header}
            </div>
          )}
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button
                type="button"
                {...pressFeedback}
                className="ir-sidebar-toggle"
                aria-label={toggleLabel}
                aria-expanded={!isCollapsed}
                aria-controls={`${id}-nav`}
                onClick={toggleCollapsed}
              >
                <span className="ir-sidebar-toggle-icon" aria-hidden="true">
                  {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                </span>
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content
                side={tipSide}
                collisionPadding={12}
                sideOffset={8}
                className="iris ir-float ir-tooltip ir-sidebar-tooltip"
              >
                {isCollapsed ? 'Expand' : 'Collapse'}
                <Tooltip.Arrow className="ir-arrow" />
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        </div>

        <nav
          id={`${id}-nav`}
          ref={navRef}
          className="ir-sidebar-nav"
          aria-label={label}
          onKeyDown={onNavKeyDown}
        >
          {sections.map((section, sectionIndex) => {
            const headingId = section.label ? `${id}-sec-${sectionIndex}` : undefined
            return (
              <div
                key={section.label ? `${sectionIndex}-${section.label}` : sectionIndex}
                className="ir-sidebar-section"
                role={section.label ? 'group' : undefined}
                aria-labelledby={headingId}
              >
                {section.label ? (
                  <div className="ir-sidebar-section-head">
                    <span id={headingId} className="ir-sidebar-section-label">
                      {section.label}
                    </span>
                  </div>
                ) : sectionIndex > 0 ? (
                  <div className="ir-sidebar-divider" aria-hidden="true" />
                ) : null}

                <ul className="ir-sidebar-list">
                  {section.items.map((item) => {
                    const isCurrent = active === item.value
                    const hasCount = item.count !== undefined && Number.isFinite(item.count)
                    const hasDot = hasCount && item.count! > 0
                    const accessibleName = hasCount ? `${item.label}, ${item.count}` : item.label
                    const initial = Array.from(item.label.trim())[0]?.toUpperCase() ?? ''

                    const content = (
                      <>
                        <span className="ir-sidebar-icon" aria-hidden="true">
                          {item.icon ?? <span className="ir-sidebar-monogram">{initial}</span>}
                          {hasDot && <span className="ir-sidebar-dot" />}
                        </span>
                        <span className="ir-sidebar-label">{item.label}</span>
                        {hasCount && (
                          <>
                            {' '}
                            <span className="ir-sidebar-count">{item.count}</span>
                          </>
                        )}
                        {item.shortcut && (
                          <kbd className="ir-key ir-sidebar-shortcut" aria-hidden="true">
                            {item.shortcut}
                          </kbd>
                        )}
                      </>
                    )

                    const control = item.href ? (
                      <a
                        {...(item.disabled ? {} : pressFeedback)}
                        href={item.disabled ? undefined : item.href}
                        role={item.disabled ? 'link' : undefined}
                        className="ir-sidebar-item"
                        data-sidebar-item=""
                        aria-label={isCollapsed ? accessibleName : undefined}
                        aria-current={isCurrent ? 'page' : undefined}
                        aria-disabled={item.disabled || undefined}
                        tabIndex={item.disabled ? -1 : undefined}
                        onClick={(event) => {
                          if (item.disabled) {
                            event.preventDefault()
                            return
                          }
                          if (item.onSelect) item.onSelect()
                          else setActive(item.value)
                        }}
                      >
                        {content}
                      </a>
                    ) : (
                      <button
                        type="button"
                        {...(item.disabled ? {} : pressFeedback)}
                        className="ir-sidebar-item"
                        data-sidebar-item=""
                        disabled={item.disabled}
                        aria-label={isCollapsed ? accessibleName : undefined}
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={() => {
                          if (item.disabled) return
                          if (item.onSelect) item.onSelect()
                          else setActive(item.value)
                        }}
                      >
                        {content}
                      </button>
                    )

                    if (item.disabled) {
                      return (
                        <li key={item.value} className="ir-sidebar-row">
                          {control}
                        </li>
                      )
                    }

                    return (
                      <li key={item.value} className="ir-sidebar-row">
                        <Tooltip.Root open={isCollapsed ? undefined : false}>
                          <Tooltip.Trigger asChild>{control}</Tooltip.Trigger>
                          <Tooltip.Portal>
                            <Tooltip.Content
                              side={tipSide}
                              collisionPadding={12}
                              sideOffset={8}
                              className="iris ir-float ir-tooltip ir-sidebar-tooltip"
                            >
                              <span>{item.label}</span>
                              {hasCount && (
                                <span className="ir-sidebar-tooltip-count">{item.count}</span>
                              )}
                              <Tooltip.Arrow className="ir-arrow" />
                            </Tooltip.Content>
                          </Tooltip.Portal>
                        </Tooltip.Root>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>

        {isCollapsed && collapsedFooter !== undefined ? (
          <div className="ir-sidebar-rail-footer">{collapsedFooter}</div>
        ) : (
          footer !== undefined && (
            <div
              className="ir-sidebar-footer"
              aria-hidden={isCollapsed || undefined}
              inert={isCollapsed || undefined}
            >
              <div className="ir-sidebar-footer-inner">{footer}</div>
            </div>
          )
        )}
      </aside>
    </Tooltip.Provider>
  )
}
