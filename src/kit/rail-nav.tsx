import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import * as T from 'radix-ui/tooltip'
import { softenSelection } from './choice'
import { pressFeedback } from './press'
import { useValue, type ValueProps } from './shared'

export interface RailNavItem {
  value: string
  label: string
  icon: ReactNode
  /** Optional keyboard shortcut displayed inside the tooltip. */
  shortcut?: string
  /** Optional numeric badge count displayed with `--iris-figures`. */
  badge?: number
  /** Render a semantic link instead of a button. */
  href?: string
  /** Run a utility action without changing the active destination. */
  onSelect?: () => void
  disabled?: boolean
}

export interface RailNavProps extends ValueProps<string> {
  label: string
  items: readonly RailNavItem[]
  /** Utility items anchored to the bottom (vertical) or trailing end (horizontal). */
  footerItems?: readonly RailNavItem[]
  /** Axis of the navigation rail. Defaults to `'vertical'`. */
  orientation?: 'vertical' | 'horizontal'
  /** Optional compact slot at the start of the rail (such as a brand mark). */
  header?: ReactNode
  /** Tooltip hover delay in milliseconds. Defaults to `200`. */
  tooltipDelay?: number
}

export function RailNav({
  label,
  items = [],
  footerItems = [],
  orientation = 'vertical',
  header,
  tooltipDelay = 200,
  ...valueProps
}: RailNavProps) {
  const allItems = [...items, ...footerItems]
  const firstEnabled = allItems.find((item) => !item.disabled && !item.onSelect)?.value ??
    allItems.find((item) => !item.disabled)?.value ?? ''

  const [active, setActive] = useValue(valueProps, firstEnabled)
  const [focused, setFocused] = useState(active || firstEnabled)
  const [rtl, setRtl] = useState(false)
  const [indicatorReady, setIndicatorReady] = useState(false)

  const navRef = useRef<HTMLElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef(new Map<string, HTMLElement>())

  function syncDirection() {
    const el = navRef.current
    if (!el) return
    const next = el.matches(':dir(rtl)')
    setRtl((prev) => (prev === next ? prev : next))
  }

  useEffect(syncDirection, [])

  // Position the active indicator pill against the active item.
  useLayoutEffect(() => {
    const nav = navRef.current
    const pill = pillRef.current
    if (!nav || !pill) return

    const place = () => {
      const currentEntry = allItems.find((entry) => entry.value === active && !entry.onSelect)
      const target = currentEntry ? itemRefs.current.get(active) : undefined
      if (!target) {
        pill.style.opacity = '0'
        return
      }
      const navRect = nav.getBoundingClientRect()
      const itemRect = target.getBoundingClientRect()
      if (orientation === 'horizontal') {
        const x = itemRect.left - navRect.left - nav.clientLeft + nav.scrollLeft + (itemRect.width - 18) / 2
        pill.style.transform = `translate3d(${Math.round(x)}px, 0, 0)`
      } else {
        const y = itemRect.top - navRect.top - nav.clientTop + nav.scrollTop + (itemRect.height - 18) / 2
        pill.style.transform = `translate3d(0, ${Math.round(y)}px, 0)`
      }
      pill.style.opacity = '1'
      setIndicatorReady(true)
    }

    place()
    const observer = new ResizeObserver(place)
    observer.observe(nav)
    const activeNode = itemRefs.current.get(active)
    if (activeNode) observer.observe(activeNode)
    return () => observer.disconnect()
  }, [active, orientation, items.length, footerItems.length, header !== undefined])

  let tabStop = allItems.findIndex((item) => !item.disabled && item.value === focused)
  if (tabStop < 0) tabStop = allItems.findIndex((item) => !item.disabled && item.value === active)
  if (tabStop < 0) tabStop = allItems.findIndex((item) => !item.disabled)

  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const nav = navRef.current
    if (!nav) return

    const isHoriz = orientation === 'horizontal'
    const validKeys = isHoriz
      ? ['ArrowLeft', 'ArrowRight', 'Home', 'End']
      : ['ArrowUp', 'ArrowDown', 'Home', 'End']
    if (!validKeys.includes(event.key)) return

    const enabled = allItems
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx >= 0)
    if (!enabled.length) return

    const currentIndex = allItems.findIndex((item) => itemRefs.current.get(item.value) === event.target)
    const pos = enabled.indexOf(currentIndex)
    if (pos < 0) return

    event.preventDefault()
    const isRtl = nav.matches(':dir(rtl)')
    const step = isHoriz
      ? (event.key === 'ArrowRight') !== isRtl
        ? 1
        : -1
      : event.key === 'ArrowDown'
        ? 1
        : -1

    const nextIdx =
      event.key === 'Home'
        ? enabled[0]
        : event.key === 'End'
          ? enabled[enabled.length - 1]
          : enabled[(pos + step + enabled.length) % enabled.length]

    const nextItem = allItems[nextIdx]
    setFocused(nextItem.value)
    itemRefs.current.get(nextItem.value)?.focus()
  }

  const tipSide = orientation === 'horizontal' ? 'top' : rtl ? 'left' : 'right'

  function renderItem(item: RailNavItem, globalIndex: number) {
    const isCurrent = !item.onSelect && active === item.value
    const hasBadge = item.badge !== undefined && Number.isFinite(item.badge) && item.badge > 0
    const badgeText = hasBadge ? (item.badge! > 99 ? '99+' : String(item.badge)) : undefined
    const accessibleLabel = hasBadge ? `${item.label}, ${item.badge}` : item.label

    const inner = (
      <>
        <span className="ir-rail-nav-icon" aria-hidden="true">
          {item.icon}
        </span>
        {hasBadge && (
          <span className="ir-rail-nav-badge" aria-hidden="true">
            {badgeText}
          </span>
        )}
      </>
    )

    const control = item.href ? (
      <a
        ref={(node) => {
          if (node) itemRefs.current.set(item.value, node)
          else itemRefs.current.delete(item.value)
        }}
        {...(item.disabled ? {} : pressFeedback)}
        href={item.disabled ? undefined : item.href}
        role={item.disabled ? 'link' : undefined}
        className="ir-rail-nav-item"
        tabIndex={item.disabled ? -1 : globalIndex === tabStop ? 0 : -1}
        aria-label={accessibleLabel}
        aria-current={isCurrent ? 'page' : undefined}
        aria-disabled={item.disabled || undefined}
        onFocus={() => setFocused(item.value)}
        onClick={(event) => {
          if (item.disabled) {
            event.preventDefault()
            return
          }
          if (item.onSelect) item.onSelect()
          else setActive(item.value)
        }}
      >
        {inner}
      </a>
    ) : (
      <button
        ref={(node) => {
          if (node) itemRefs.current.set(item.value, node)
          else itemRefs.current.delete(item.value)
        }}
        type="button"
        {...(item.disabled ? {} : pressFeedback)}
        className="ir-rail-nav-item"
        disabled={item.disabled}
        tabIndex={globalIndex === tabStop ? 0 : -1}
        aria-label={accessibleLabel}
        aria-current={isCurrent ? 'page' : undefined}
        onFocus={() => setFocused(item.value)}
        onClick={() => {
          if (item.disabled) return
          if (item.onSelect) item.onSelect()
          else setActive(item.value)
        }}
      >
        {inner}
      </button>
    )

    if (item.disabled) {
      return (
        <li key={item.value} className="ir-rail-nav-entry">
          {control}
        </li>
      )
    }

    return (
      <li key={item.value} className="ir-rail-nav-entry">
        <T.Root>
          <T.Trigger asChild>{control}</T.Trigger>
          <T.Portal>
            <T.Content
              side={tipSide}
              sideOffset={10}
              collisionPadding={12}
              className="iris ir-float ir-tooltip ir-rail-nav-tooltip"
            >
              <span>{item.label}</span>
              {hasBadge && <span className="ir-rail-nav-tooltip-badge">{badgeText}</span>}
              {item.shortcut && <kbd className="ir-key ir-rail-nav-tooltip-key">{item.shortcut}</kbd>}
              <T.Arrow className="ir-arrow" />
            </T.Content>
          </T.Portal>
        </T.Root>
      </li>
    )
  }

  return (
    <T.Provider delayDuration={tooltipDelay} skipDelayDuration={300}>
      <nav
        ref={navRef}
        className="iris ir-rail-nav"
        aria-label={label}
        data-orientation={orientation}
        data-ready={indicatorReady ? 'true' : undefined}
        onPointerEnter={syncDirection}
        onFocusCapture={syncDirection}
        onKeyDown={handleKeyDown}
      >
        <span
          ref={pillRef}
          className="ir-rail-nav-pill"
          aria-hidden="true"
          onTransitionRun={softenSelection}
        >
          <span />
        </span>

        {header !== undefined && <div className="ir-rail-nav-header">{header}</div>}

        <ul className="ir-rail-nav-group">
          {items.map((item, index) => renderItem(item, index))}
        </ul>

        {footerItems.length > 0 && (
          <>
            <span className="ir-rail-nav-sep" aria-hidden="true" />
            <ul className="ir-rail-nav-group ir-rail-nav-footer">
              {footerItems.map((item, index) => renderItem(item, items.length + index))}
            </ul>
          </>
        )}
      </nav>
    </T.Provider>
  )
}
