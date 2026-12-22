import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import type { Tone } from './shared'

export interface NotificationItem {
  id: string
  title: string
  description?: string
  time: string
  unread?: boolean
  icon?: ReactNode
  tone?: Tone
  onSelect?: () => void
}

export interface NotificationListProps {
  label: string
  items: readonly NotificationItem[]
  onRead?: (id: string) => void
  onReadAll?: () => void
  onDismiss?: (id: string) => void
  empty?: ReactNode
}

interface DotDissolve {
  delay: number
  duration: number
  key: number
}

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const NotificationRow = memo(function NotificationRow({
  item,
  isClosing,
  dissolve,
  hasRead,
  hasDismiss,
  registerRow,
  onSelect,
  onDismiss,
  onFinishDissolve,
}: {
  item: NotificationItem
  isClosing: boolean
  dissolve?: DotDissolve
  hasRead: boolean
  hasDismiss: boolean
  registerRow: (id: string, node: HTMLLIElement | null) => void
  onSelect: (item: NotificationItem) => void
  onDismiss: (id: string) => void
  onFinishDissolve: (id: string, key: number) => void
}) {
  const interactive = hasRead || Boolean(item.onSelect)
  const dotStyle = dissolve
    ? ({
        animationDelay: `${dissolve.delay}ms`,
        animationDuration: `${dissolve.duration}ms`,
      } as CSSProperties)
    : undefined

  const content = (
    <span className="ir-contact ir-notification-list-body">
      <span
        key={dissolve ? `dot-${dissolve.key}` : 'dot'}
        className="ir-notification-list-dot"
        data-dissolving={dissolve ? 'true' : undefined}
        style={dotStyle}
        onAnimationEnd={dissolve ? () => onFinishDissolve(item.id, dissolve.key) : undefined}
        aria-hidden="true"
      />
      {item.icon && (
        <span className="ir-notification-list-icon ir-tone" data-tone={item.tone} aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className="ir-notification-list-copy">
        <span className="ir-notification-list-top">
          <span className="ir-notification-list-name">
            {item.unread && <span className="ir-sr">Unread: </span>}
            {item.title}
          </span>
          <span className="ir-notification-list-time">{item.time}</span>
        </span>
        {item.description && <span className="ir-notification-list-desc">{item.description}</span>}
      </span>
    </span>
  )

  return (
    <li
      ref={(node) => registerRow(item.id, node)}
      className="ir-notification-list-row"
      data-unread={item.unread || undefined}
      data-closing={isClosing || undefined}
      inert={isClosing || undefined}
    >
      <div className="ir-notification-list-clip">
        <div className="ir-notification-list-item">
          {interactive ? (
            <button
              type="button"
              {...pressFeedback}
              className="ir-notification-list-trigger"
              onClick={() => onSelect(item)}
            >
              {content}
            </button>
          ) : (
            <div className="ir-notification-list-trigger" data-static="true">
              {content}
            </div>
          )}
          {hasDismiss && (
            <button
              type="button"
              {...pressFeedback}
              className="ir-close ir-notification-list-dismiss"
              aria-label={`Dismiss ${item.title}`}
              onClick={() => onDismiss(item.id)}
              disabled={isClosing}
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </li>
  )
})

export function NotificationList({
  label,
  items,
  onRead,
  onReadAll,
  onDismiss,
  empty,
}: NotificationListProps) {
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const rowRefs = useRef(new Map<string, HTMLLIElement>())
  const timersRef = useRef(new Map<string, number>())
  const itemsRef = useRef(items)
  const closingRef = useRef<ReadonlySet<string>>(new Set())
  const onReadRef = useRef(onRead)
  const onDismissRef = useRef(onDismiss)
  const [closing, setClosing] = useState<ReadonlySet<string>>(() => new Set())
  const [hasHadItems, setHasHadItems] = useState(() => items.length > 0)

  itemsRef.current = items
  closingRef.current = closing
  onReadRef.current = onRead
  onDismissRef.current = onDismiss

  if (!hasHadItems && items.length > 0) {
    setHasHadItems(true)
  }

  // Compute unread list and non-closing unread count in a single pass.
  const currentUnread: string[] = []
  let unreadCount = 0
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (item.unread) {
      currentUnread.push(item.id)
      if (!closing.has(item.id)) unreadCount++
    }
  }

  const prevUnreadCount = useRef(unreadCount)
  const [countState, setCountState] = useState({ count: unreadCount, changes: 0 })

  if (countState.count !== unreadCount) {
    setCountState({ count: unreadCount, changes: countState.changes + 1 })
  }

  const [prevUnread, setPrevUnread] = useState<readonly string[]>(() => currentUnread)
  const [dissolving, setDissolving] = useState<ReadonlyMap<string, DotDissolve>>(() => new Map())
  const [dissolveGen, setDissolveGen] = useState(0)

  const unreadChanged =
    currentUnread.length !== prevUnread.length ||
    currentUnread.some((id, index) => id !== prevUnread[index])

  if (unreadChanged) {
    const currentUnreadSet = new Set(currentUnread)
    const currentIds = new Set(items.map((item) => item.id))
    const prevUnreadSet = new Set(prevUnread)
    const newlyRead = items
      .filter(
        (item) => prevUnreadSet.has(item.id) && !currentUnreadSet.has(item.id) && !closing.has(item.id)
      )
      .map((item) => item.id)

    setPrevUnread(currentUnread)

    if (newlyRead.length > 0 || dissolving.size > 0) {
      const next = new Map(dissolving)
      for (const id of next.keys()) {
        if (!currentIds.has(id) || currentUnreadSet.has(id) || closing.has(id)) next.delete(id)
      }
      if (newlyRead.length > 0) {
        const count = newlyRead.length
        const duration = count === 1 ? 200 : count === 2 ? 150 : count === 3 ? 130 : 110
        const stagger = count > 1 ? (240 - duration) / (count - 1) : 0
        const gen = dissolveGen + 1
        setDissolveGen(gen)
        newlyRead.forEach((id, index) => {
          next.set(id, {
            delay: Math.round(index * stagger),
            duration,
            key: gen,
          })
        })
      }
      setDissolving(next)
    }
  }

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer)
      timers.clear()
    }
  }, [])

  useEffect(() => {
    const previous = prevUnreadCount.current
    prevUnreadCount.current = unreadCount
    if (previous !== unreadCount) {
      respond(countRef.current, 'pop')
    }
  }, [unreadCount])

  useEffect(() => {
    if (dissolving.size === 0) return
    if (prefersReducedMotion(rootRef.current)) {
      setDissolving(new Map())
      return
    }
    const timer = window.setTimeout(() => setDissolving(new Map()), 290)
    return () => window.clearTimeout(timer)
  }, [dissolving])

  const finishDissolve = useCallback((id: string, key: number) => {
    setDissolving((prev) => {
      const entry = prev.get(id)
      if (!entry || entry.key !== key) return prev
      const next = new Map(prev)
      next.delete(id)
      return next
    })
  }, [])

  const registerRow = useCallback((id: string, node: HTMLLIElement | null) => {
    if (node) rowRefs.current.set(id, node)
    else rowRefs.current.delete(id)
  }, [])

  function focusTarget(targetId: string | null) {
    if (targetId) {
      const row = rowRefs.current.get(targetId)
      const control =
        row?.querySelector<HTMLElement>('button.ir-notification-list-trigger') ??
        row?.querySelector<HTMLElement>('button.ir-notification-list-dismiss')
      control?.focus({ preventScroll: true })
      return
    }
    scrollRef.current?.focus({ preventScroll: true })
  }

  const startDismiss = useCallback((id: string) => {
    if (closingRef.current.has(id)) return
    const active = itemsRef.current.filter((item) => !closingRef.current.has(item.id))
    const index = active.findIndex((item) => item.id === id)
    const nextId = index >= 0 ? (active[index + 1]?.id ?? active[index - 1]?.id ?? null) : null

    focusTarget(nextId)

    if (prefersReducedMotion(rootRef.current)) {
      onDismissRef.current?.(id)
      return
    }

    setClosing((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })

    const timer = window.setTimeout(() => {
      timersRef.current.delete(id)
      setClosing((prev) => {
        if (!prev.has(id)) return prev
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      if (itemsRef.current.some((item) => item.id === id)) {
        onDismissRef.current?.(id)
      }
    }, 120)
    timersRef.current.set(id, timer)
  }, [])

  const handleSelect = useCallback((item: NotificationItem) => {
    if (item.unread) onReadRef.current?.(item.id)
    item.onSelect?.()
  }, [])

  const hasRead = Boolean(onRead)
  const hasDismiss = Boolean(onDismiss)

  return (
    <div ref={rootRef} className="iris ir-notification-list">
      <div className="ir-notification-list-head">
        <div className="ir-notification-list-heading">
          <span id={titleId} className="ir-notification-list-title">
            {label}
          </span>
          <span
            ref={countRef}
            className="ir-notification-list-count"
            data-unread={unreadCount > 0 || undefined}
            aria-live="polite"
            aria-atomic="true"
          >
            <span key={countState.changes} className={countState.changes > 0 ? 'ir-change' : undefined}>
              {unreadCount}
            </span>
            <span className="ir-sr"> unread</span>
          </span>
        </div>
        {onReadAll && (
          <button
            type="button"
            {...pressFeedback}
            className="ir-notification-list-read-all"
            disabled={unreadCount === 0}
            onClick={onReadAll}
          >
            <span className="ir-contact">Mark all read</span>
          </button>
        )}
      </div>
      <div
        ref={scrollRef}
        className="ir-notification-list-scroll"
        tabIndex={0}
        role="region"
        aria-labelledby={titleId}
      >
        {items.length > 0 ? (
          <ul className="ir-notification-list-items" aria-labelledby={titleId}>
            {items.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                isClosing={closing.has(item.id)}
                dissolve={!item.unread ? dissolving.get(item.id) : undefined}
                hasRead={hasRead}
                hasDismiss={hasDismiss}
                registerRow={registerRow}
                onSelect={handleSelect}
                onDismiss={startDismiss}
                onFinishDissolve={finishDissolve}
              />
            ))}
          </ul>
        ) : (
          <div className="ir-notification-list-empty" data-entered={hasHadItems || undefined} role="status">
            {empty ?? 'No notifications'}
          </div>
        )}
      </div>
    </div>
  )
}
