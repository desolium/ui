import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import * as T from 'radix-ui/tooltip'
import { softenSelection } from './choice'
import { pressFeedback } from './press'
import { useValue, type ValueProps } from './shared'

function readScopedAttr(el: Element | null | undefined, attr: string) {
  if (!el) return null
  const host = el.closest(`[${attr}]`)
  const doc = el.ownerDocument
  if (!host || host === doc.documentElement || host === doc.body) return null
  return host.getAttribute(attr)
}

function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const doc = target.ownerDocument
  const origin = source?.isConnected ? source : doc.activeElement
  if (origin && target.contains(origin)) return
  const theme = readScopedAttr(origin, 'data-theme')
  const motion = readScopedAttr(origin, 'data-motion')
  if (theme) target.setAttribute('data-theme', theme)
  else target.removeAttribute('data-theme')
  if (motion) target.setAttribute('data-motion', motion)
  else target.removeAttribute('data-motion')
}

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
  const allItems = useMemo(() => [...items, ...footerItems], [items, footerItems])
  const firstEnabled = useMemo(
    () =>
      allItems.find((item) => !item.disabled && !item.onSelect)?.value ??
      allItems.find((item) => !item.disabled)?.value ??
      '',
    [allItems]
  )

  const [active, setActive] = useValue(valueProps, firstEnabled)
  const [focused, setFocused] = useState(active || firstEnabled)
  const [rtl, setRtl] = useState(false)

  const navRef = useRef<HTMLElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef(new Map<string, HTMLElement>())
  const placedRef = useRef(false)
  const prevOrientationRef = useRef(orientation)
  const prevActiveRef = useRef(active)
  const activeRef = useRef(active)
  activeRef.current = active
  const allItemsRef = useRef(allItems)
  allItemsRef.current = allItems
  const orientationRef = useRef(orientation)
  orientationRef.current = orientation
  const restoreRafRef = useRef<{ a: number; b: number }>({ a: 0, b: 0 })

  function cancelRestore() {
    if (restoreRafRef.current.a) {
      cancelAnimationFrame(restoreRafRef.current.a)
      restoreRafRef.current.a = 0
    }
    if (restoreRafRef.current.b) {
      cancelAnimationFrame(restoreRafRef.current.b)
      restoreRafRef.current.b = 0
    }
  }

  function placePill(instant: boolean) {
    const nav = navRef.current
    const pill = pillRef.current
    if (!nav || !pill) return

    cancelRestore()
    const currentValue = activeRef.current
    const currentEntry = allItemsRef.current.find((entry) => entry.value === currentValue && !entry.onSelect)
    const target = currentEntry ? itemRefs.current.get(currentValue) : undefined
    if (!target) {
      pill.style.opacity = '0'
      return
    }

    if (instant) {
      pill.style.transition = 'none'
    } else {
      pill.style.transition = ''
    }

    const navRect = nav.getBoundingClientRect()
    const itemRect = target.getBoundingClientRect()
    if (orientationRef.current === 'horizontal') {
      const x = itemRect.left - navRect.left - nav.clientLeft + nav.scrollLeft + (itemRect.width - 18) / 2
      pill.style.transform = `translate3d(${Math.round(x)}px, 0, 0)`
    } else {
      const y = itemRect.top - navRect.top - nav.clientTop + nav.scrollTop + (itemRect.height - 18) / 2
      pill.style.transform = `translate3d(0, ${Math.round(y)}px, 0)`
    }
    pill.style.opacity = '1'
    placedRef.current = true

    if (instant) {
      restoreRafRef.current.a = requestAnimationFrame(() => {
        restoreRafRef.current.a = 0
        restoreRafRef.current.b = requestAnimationFrame(() => {
          restoreRafRef.current.b = 0
          if (pillRef.current) pillRef.current.style.transition = ''
        })
      })
    }
  }

  function syncDirection() {
    const el = navRef.current
    if (!el) return
    const next = el.matches(':dir(rtl)')
    setRtl((prev) => (prev === next ? prev : next))
  }

  useEffect(syncDirection, [])

  // Keep roving tabStop aligned when active changes externally while focus is outside the rail.
  useEffect(() => {
    const nav = navRef.current
    if (!active) return
    if (!nav || !nav.contains(nav.ownerDocument.activeElement)) {
      setFocused(active)
    }
  }, [active])

  // Position the active indicator pill; snap on mount, layout shift or orientation change, glide on destination switch.
  useLayoutEffect(() => {
    const orientationChanged = prevOrientationRef.current !== orientation
    const activeChanged = prevActiveRef.current !== active
    prevOrientationRef.current = orientation
    prevActiveRef.current = active
    placePill(!placedRef.current || orientationChanged || !activeChanged)
  }, [active, orientation, allItems, header !== undefined])

  // Snap the indicator directly under the selection on container resize (no travel blur).
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    let initial = true
    const observer = new ResizeObserver(() => {
      if (initial) {
        initial = false
        return
      }
      placePill(true)
    })
    observer.observe(nav)
    return () => {
      observer.disconnect()
      cancelRestore()
    }
  }, [])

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
  const safeDelay = Number.isFinite(tooltipDelay) ? Math.max(0, tooltipDelay) : 200

  function renderItem(item: RailNavItem, globalIndex: number) {
    const isCurrent = !item.onSelect && active === item.value
    const badgeCount = item.badge !== undefined && Number.isFinite(item.badge) ? Math.trunc(item.badge) : 0
    const hasBadge = badgeCount > 0
    const badgeText = hasBadge ? (badgeCount > 99 ? '99+' : String(badgeCount)) : undefined
    const accessibleLabel = hasBadge ? `${item.label}, ${badgeCount}` : item.label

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
              ref={(node) => {
                applyScopedContext(node, navRef.current)
              }}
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
    <T.Provider delayDuration={safeDelay} skipDelayDuration={300}>
      <nav
        ref={navRef}
        className="iris ir-rail-nav"
        aria-label={label}
        data-orientation={orientation}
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
