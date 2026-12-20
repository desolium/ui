import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import LoaderCircle from 'lucide-react/icons/loader-circle'
import { fromPointer, pressFeedback } from './press'
import type { Tone } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface ActivityItem {
  id: string
  actor?: string
  action: ReactNode
  target?: string
  href?: string
  time: string
  icon?: ReactNode
  tone?: Tone
  detail?: ReactNode
}

export interface ActivityGroup {
  label: string
  items: readonly ActivityItem[]
}

export interface ActivityFeedProps {
  label: string
  groups: readonly ActivityGroup[]
  onLoadMore?: () => void
  loading?: boolean
  empty?: ReactNode
  /** Drop the frame and background, for content that already sits on a panel. */
  plain?: boolean
}

interface LoadAnchor {
  scrollTop: number
  hadFocus: boolean
  fromMouse: boolean
  prevIds: ReadonlySet<string>
  sawLoading: boolean
}

function getInitials(name?: string) {
  if (!name) return ''
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toUpperCase()
}

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function sameIds(a: readonly string[], b: readonly string[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function blockBusyClick(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault()
  event.stopPropagation()
}

export function ActivityFeed({
  label,
  groups = [],
  onLoadMore,
  loading = false,
  empty,
  plain,
}: ActivityFeedProps) {
  const baseId = useId()
  const titleId = `${baseId}-title`
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const anchorRef = useRef<LoadAnchor | null>(null)
  const userScrolledRef = useRef(false)

  const visibleGroups = groups.filter((group) => group.items.length > 0)
  const currentIds = visibleGroups.flatMap((group) => group.items.map((item) => item.id))
  const currentIdsKey = currentIds.join('\0')
  const hasItems = currentIds.length > 0
  const hasLoadMore = Boolean(onLoadMore)

  const [arrival, setArrival] = useState<{
    prevIds: readonly string[]
    entering: ReadonlySet<string>
  }>(() => ({
    prevIds: currentIds,
    entering: new Set(),
  }))

  if (!sameIds(currentIds, arrival.prevIds)) {
    const prevSet = new Set(arrival.prevIds)
    const nextEntering = new Set<string>()
    if (arrival.prevIds.length > 0 && currentIds.some((id) => prevSet.has(id))) {
      for (const id of currentIds) {
        if (prevSet.has(id)) break
        nextEntering.add(id)
      }
    }
    setArrival({ prevIds: currentIds, entering: nextEntering })
  }

  useEffect(() => {
    if (!arrival.entering.size) return
    const delay = prefersReducedMotion(rootRef.current) ? 0 : 280
    const timer = window.setTimeout(() => {
      setArrival((prev) => (prev.entering.size ? { ...prev, entering: new Set() } : prev))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [arrival.entering])

  useBeforePaint(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    if (loading) {
      anchor.sawLoading = true
      return
    }
    const newItemId = currentIds.find((id) => !anchor.prevIds.has(id))
    const done = Boolean(newItemId) || !hasLoadMore || anchor.sawLoading
    if (!done) return

    anchorRef.current = null
    userScrolledRef.current = false
    const scroller = scrollRef.current
    if (scroller) scroller.scrollTop = anchor.scrollTop

    if (anchor.hadFocus) {
      const target =
        loadMoreRef.current ??
        (newItemId ? itemRefs.current.get(newItemId) : undefined) ??
        scroller
      if (target) {
        if (anchor.fromMouse) fromPointer(target)
        target.focus({ preventScroll: true })
      }
      if (scroller) scroller.scrollTop = anchor.scrollTop
    }
  }, [currentIdsKey, loading, hasLoadMore])

  function handleLoadMore() {
    if (loading || !onLoadMore) return
    const scroller = scrollRef.current
    userScrolledRef.current = false
    anchorRef.current = {
      scrollTop: scroller ? scroller.scrollTop : 0,
      hadFocus: document.activeElement === loadMoreRef.current,
      fromMouse: Boolean(loadMoreRef.current?.hasAttribute('data-ir-pointer')),
      prevIds: new Set(currentIds),
      sawLoading: false,
    }
    onLoadMore()
  }

  function markManualScroll() {
    if (anchorRef.current && loading) userScrolledRef.current = true
  }

  function handleScrollKey(event: KeyboardEvent<HTMLDivElement>) {
    if (
      anchorRef.current &&
      loading &&
      ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)
    ) {
      userScrolledRef.current = true
    }
  }

  return (
    <div ref={rootRef} className="iris ir-activity-feed" data-plain={plain || undefined}>
      <h2 id={titleId} className="ir-sr">
        {label}
      </h2>
      <div
        ref={scrollRef}
        className="ir-activity-feed-scroll"
        tabIndex={0}
        role="region"
        aria-labelledby={titleId}
        onWheel={markManualScroll}
        onTouchMove={markManualScroll}
        onPointerDown={markManualScroll}
        onKeyDown={handleScrollKey}
        onScroll={() => {
          if (anchorRef.current && loading && userScrolledRef.current && scrollRef.current) {
            anchorRef.current.scrollTop = scrollRef.current.scrollTop
          }
        }}
      >
        {hasItems ? (
          <ol className="ir-activity-feed-groups">
            {(() => {
              const seenLabels = new Map<string, number>()
              return visibleGroups.map((group, groupIndex) => {
                const count = seenLabels.get(group.label) ?? 0
                seenLabels.set(group.label, count + 1)
                const groupKey = count === 0 ? group.label : `${group.label}-${count}`
                const headingId = `${baseId}-group-${groupIndex}`
                return (
                  <li key={groupKey} className="ir-activity-feed-group">
                  <h3 id={headingId} className="ir-activity-feed-heading">
                    {group.label}
                  </h3>
                  <ol className="ir-activity-feed-items" aria-labelledby={headingId}>
                    {group.items.map((item) => {
                      const initials = getInitials(item.actor)
                      const isEntering = arrival.entering.has(item.id)
                      return (
                        <li
                          key={item.id}
                          ref={(node) => {
                            if (node) itemRefs.current.set(item.id, node)
                            else itemRefs.current.delete(item.id)
                          }}
                          tabIndex={-1}
                          className="ir-activity-feed-item"
                          data-entering={isEntering || undefined}
                        >
                          <span
                            className={item.tone ? 'ir-activity-feed-node ir-tone' : 'ir-activity-feed-node'}
                            data-tone={item.tone}
                            aria-hidden="true"
                          >
                            {item.icon ? (
                              item.icon
                            ) : initials ? (
                              initials
                            ) : (
                              <span className="ir-activity-feed-dot" />
                            )}
                          </span>
                          <div className="ir-activity-feed-body">
                            <div className="ir-activity-feed-line">
                              <p className="ir-activity-feed-text">
                                {item.actor && (
                                  <>
                                    <strong className="ir-activity-feed-actor">{item.actor}</strong>{' '}
                                  </>
                                )}
                                {item.href && !item.target ? (
                                  <a
                                    className="ir-activity-feed-target ir-activity-feed-link"
                                    href={item.href}
                                    {...pressFeedback}
                                  >
                                    {item.action}
                                  </a>
                                ) : (
                                  <span className="ir-activity-feed-action">{item.action}</span>
                                )}
                                {item.target && (
                                  <>
                                    {' '}
                                    {item.href ? (
                                      <a
                                        className="ir-activity-feed-target ir-activity-feed-link"
                                        href={item.href}
                                        {...pressFeedback}
                                      >
                                        {item.target}
                                      </a>
                                    ) : (
                                      <span className="ir-activity-feed-target">{item.target}</span>
                                    )}
                                  </>
                                )}
                              </p>
                              <time className="ir-activity-feed-time">{item.time}</time>
                            </div>
                            {item.detail && <div className="ir-activity-feed-detail">{item.detail}</div>}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </li>
              )
            })
            })()}
          </ol>
        ) : loading ? (
          <div className="ir-activity-feed-empty" role="status">
            <LoaderCircle size={16} className="ir-activity-feed-spin" aria-hidden="true" />
            <span>Loading activity…</span>
          </div>
        ) : (
          <div className="ir-activity-feed-empty" role="status">
            {empty ?? 'No activity yet'}
          </div>
        )}
        {onLoadMore && hasItems && (
          <div className="ir-activity-feed-footer">
            <button
              ref={loadMoreRef}
              type="button"
              className="ir-activity-feed-more"
              aria-busy={loading || undefined}
              aria-disabled={loading || undefined}
              onPointerDownCapture={(event) => {
                if (!loading) pressFeedback.onPointerDownCapture(event)
              }}
              onKeyDownCapture={(event) => {
                if (!loading) pressFeedback.onKeyDownCapture(event)
              }}
              onKeyUpCapture={pressFeedback.onKeyUpCapture}
              onClickCapture={loading ? blockBusyClick : pressFeedback.onClickCapture}
              onClick={handleLoadMore}
            >
              <span className="ir-contact">
                {loading && (
                  <LoaderCircle size={14} className="ir-activity-feed-spin" aria-hidden="true" />
                )}
                <span>{loading ? 'Loading…' : 'Load more'}</span>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
