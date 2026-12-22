import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import ArrowDown from 'lucide-react/icons/arrow-down'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Search from 'lucide-react/icons/search'
import Trash2 from 'lucide-react/icons/trash-2'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { ActionKey, useValue } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export type LogLevel = 'debug' | 'info' | 'warning' | 'error'

export interface LogEntry {
  id: string
  time: string
  level: LogLevel
  message: string
  source?: string
  detail?: string
}

export interface LogViewerProps {
  label: string
  entries: readonly LogEntry[]
  follow?: boolean
  defaultFollow?: boolean
  onFollowChange?: (follow: boolean) => void
  height?: number
  onClear?: () => void
  empty?: ReactNode
}

const LEVELS: readonly LogLevel[] = ['debug', 'info', 'warning', 'error']
const LEVEL_SHORT: Record<LogLevel, string> = {
  debug: 'DBG',
  info: 'INF',
  warning: 'WRN',
  error: 'ERR',
}
const LEVEL_NAME: Record<LogLevel, string> = {
  debug: 'Debug',
  info: 'Info',
  warning: 'Warning',
  error: 'Error',
}
const LEVEL_FILTER_LABEL: Record<LogLevel, string> = {
  debug: 'Debug',
  info: 'Info',
  warning: 'Warn',
  error: 'Error',
}

const WINDOW_THRESHOLD = 150
const ESTIMATED_ROW_HEIGHT = 28
const OVERSCAN = 14
const BOTTOM_TOLERANCE = 4

function renderMarked(text: string, needle: string): ReactNode {
  if (!needle) return text
  const lower = text.toLowerCase()
  const query = needle.toLowerCase()
  const len = query.length
  const parts: ReactNode[] = []
  let start = 0
  let index = lower.indexOf(query, start)
  let key = 0

  while (index !== -1) {
    if (index > start) parts.push(text.slice(start, index))
    parts.push(
      <mark key={key++} className="ir-log-viewer-mark">
        {text.slice(index, index + len)}
      </mark>
    )
    start = index + len
    index = lower.indexOf(query, start)
  }

  if (start === 0) return text
  if (start < text.length) parts.push(text.slice(start))
  return parts
}

function findOffsetIndex(offsets: readonly number[], target: number) {
  let lo = 0
  let hi = Math.max(0, offsets.length - 2)
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1
    if (offsets[mid] <= target) lo = mid
    else hi = mid - 1
  }
  return lo
}

const LogRow = memo(function LogRow({
  entry,
  baseId,
  isOpen,
  windowed,
  needle,
  onToggle,
  onMeasure,
}: {
  entry: LogEntry
  baseId: string
  isOpen: boolean
  windowed: boolean
  needle: string
  onToggle: (id: string) => void
  onMeasure: (id: string, node: HTMLLIElement) => void
}) {
  const rowRef = useRef<HTMLLIElement>(null)
  const hasDetail = Boolean(entry.detail)
  const detailId = `${baseId}-detail-${entry.id}`
  const levelName = LEVEL_NAME[entry.level] ?? String(entry.level)
  const levelShort = LEVEL_SHORT[entry.level] ?? String(entry.level).slice(0, 3).toUpperCase()

  // Measure only when content or expansion changes in windowed mode, never on unrelated renders.
  useBeforePaint(() => {
    if (windowed && rowRef.current) onMeasure(entry.id, rowRef.current)
  }, [windowed, entry.id, entry.message, entry.source, entry.detail, isOpen, onMeasure])

  function handleLineClick(event: MouseEvent<HTMLDivElement>) {
    if (!hasDetail) return
    if (event.target instanceof Element && event.target.closest('button')) return
    const selection = typeof window !== 'undefined' ? window.getSelection() : null
    if (selection && !selection.isCollapsed) return
    onToggle(entry.id)
  }

  return (
    <li
      ref={rowRef}
      className="ir-log-viewer-row"
      data-level={entry.level}
      data-expandable={hasDetail || undefined}
      data-expanded={isOpen || undefined}
      data-windowed={windowed ? 'true' : 'false'}
    >
      <div className="ir-log-viewer-line" onClick={handleLineClick}>
        {hasDetail ? (
          <button
            type="button"
            {...pressFeedback}
            className="ir-log-viewer-toggle"
            aria-expanded={isOpen}
            aria-controls={detailId}
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} details for ${entry.time} ${levelName} entry`}
            onClick={() => onToggle(entry.id)}
          >
            <ChevronRight size={12} aria-hidden />
          </button>
        ) : (
          <span className="ir-log-viewer-spacer" aria-hidden />
        )}
        <span className="ir-log-viewer-time">{entry.time}</span>
        <span className="ir-log-viewer-level" data-level={entry.level}>
          <span aria-hidden>{levelShort}</span>
          <span className="ir-sr">{levelName}</span>
        </span>
        <span className="ir-log-viewer-text">
          {entry.source && (
            <span className="ir-log-viewer-source">{renderMarked(entry.source, needle)}</span>
          )}
          {renderMarked(entry.message, needle)}
        </span>
      </div>
      {isOpen && entry.detail && (
        <pre id={detailId} className="ir-log-viewer-detail">
          {renderMarked(entry.detail, needle)}
        </pre>
      )}
    </li>
  )
})

export function LogViewer({
  label,
  entries,
  follow,
  defaultFollow = true,
  onFollowChange,
  height = 200,
  onClear,
  empty,
}: LogViewerProps) {
  const baseId = useId()
  const [isFollowing, setFollowing] = useValue(
    { value: follow, defaultValue: defaultFollow, onValueChange: onFollowChange },
    true
  )
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const activeQuery = entries.length > 80 ? deferredQuery : query
  const trimmedQuery = activeQuery.trim()
  const [levels, setLevels] = useState<ReadonlySet<LogLevel>>(() => new Set())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const [atBottom, setAtBottom] = useState(isFollowing)
  const [pendingCount, setPendingCount] = useState(0)
  const [windowScroll, setWindowScroll] = useState<number | null>(null)
  const [measureTick, setMeasureTick] = useState(0)
  const [announcement, setAnnouncement] = useState('')

  const searchRef = useRef<HTMLInputElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const programmaticTargetRef = useRef<number | null>(null)
  const lastScrollTopRef = useRef(0)
  const seenIdsRef = useRef<Set<string> | null>(null)
  const prevEntriesRef = useRef<readonly LogEntry[]>(entries)
  const wasFollowingRef = useRef(isFollowing)
  const prevEntryCountRef = useRef(entries.length)
  const heightsRef = useRef<Map<string, number>>(new Map())
  const measureFrameRef = useRef<number | null>(null)
  const scrollFrameRef = useRef<number | null>(null)
  const announceFrameRef = useRef<number | null>(null)
  const programmaticFrameRef = useRef<number | null>(null)
  const announceTimerRef = useRef<number | null>(null)
  const lastBurstAnnounceRef = useRef(0)
  const mountedRef = useRef(false)
  const expandingRef = useRef(false)

  const viewportHeight = Number.isFinite(height) ? Math.max(96, Math.round(height)) : 200

  const filtered = useMemo(() => {
    const needle = trimmedQuery.toLowerCase()
    const hasLevels = levels.size > 0
    if (!needle && !hasLevels) return entries
    return entries.filter((entry) => {
      if (hasLevels && !levels.has(entry.level)) return false
      if (!needle) return true
      if (entry.message.toLowerCase().includes(needle)) return true
      if (entry.source && entry.source.toLowerCase().includes(needle)) return true
      if (entry.detail && entry.detail.toLowerCase().includes(needle)) return true
      return false
    })
  }, [entries, levels, trimmedQuery])

  const isFiltered = trimmedQuery.length > 0 || levels.size > 0
  const windowed = filtered.length > WINDOW_THRESHOLD

  const offsets = useMemo(() => {
    if (!windowed) return null
    const list = new Array<number>(filtered.length + 1)
    list[0] = 0
    const heights = heightsRef.current
    for (let i = 0; i < filtered.length; i++) {
      const entry = filtered[i]
      const fallback = expanded.has(entry.id) ? ESTIMATED_ROW_HEIGHT * 3 : ESTIMATED_ROW_HEIGHT
      list[i + 1] = list[i] + (heights.get(entry.id) ?? fallback)
    }
    return list
    // measureTick intentionally triggers recalculation when measured row heights update.
  }, [windowed, filtered, expanded, measureTick])

  const totalHeight = offsets ? offsets[filtered.length] : 0

  let startIndex = 0
  let endIndex = filtered.length
  if (windowed && offsets) {
    const anchorScroll = isFollowing
      ? Math.max(0, totalHeight - viewportHeight)
      : (windowScroll ?? Math.max(0, totalHeight - viewportHeight))
    const rawStart = findOffsetIndex(offsets, anchorScroll)
    const rawEnd = findOffsetIndex(offsets, anchorScroll + viewportHeight) + 1
    startIndex = Math.max(0, rawStart - OVERSCAN)
    endIndex = Math.min(filtered.length, rawEnd + OVERSCAN)
  }

  const visibleRows = windowed ? filtered.slice(startIndex, endIndex) : filtered
  const padTop = windowed && offsets ? offsets[startIndex] : 0
  const padBottom = windowed && offsets ? Math.max(0, totalHeight - offsets[endIndex]) : 0

  const stateRef = useRef({
    entries,
    isFollowing,
    windowed,
    windowScroll,
    setFollowing,
  })
  stateRef.current = { entries, isFollowing, windowed, windowScroll, setFollowing }

  function announce(message: string) {
    setAnnouncement('')
    if (typeof window === 'undefined') return
    if (announceFrameRef.current !== null) window.cancelAnimationFrame(announceFrameRef.current)
    announceFrameRef.current = window.requestAnimationFrame(() => {
      announceFrameRef.current = null
      setAnnouncement(message)
    })
  }

  function clearProgrammaticSoon() {
    if (typeof window === 'undefined') return
    if (programmaticFrameRef.current !== null) window.cancelAnimationFrame(programmaticFrameRef.current)
    programmaticFrameRef.current = window.requestAnimationFrame(() => {
      programmaticFrameRef.current = null
      programmaticTargetRef.current = null
    })
  }

  function scrollToBottom() {
    const el = viewportRef.current
    if (!el) return
    const target = Math.max(0, el.scrollHeight - el.clientHeight)
    programmaticTargetRef.current = target
    el.scrollTop = target
    lastScrollTopRef.current = el.scrollTop
    setAtBottom((prev) => (prev ? prev : true))
    if (windowed) setWindowScroll(target)
    clearProgrammaticSoon()
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      if (measureFrameRef.current !== null) window.cancelAnimationFrame(measureFrameRef.current)
      if (scrollFrameRef.current !== null) window.cancelAnimationFrame(scrollFrameRef.current)
      if (announceFrameRef.current !== null) window.cancelAnimationFrame(announceFrameRef.current)
      if (programmaticFrameRef.current !== null) window.cancelAnimationFrame(programmaticFrameRef.current)
      if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current)
    }
  }, [])

  // Keep seen IDs and pending count aligned with following state without allocating a Set on every tick while following.
  useEffect(() => {
    if (entries.length === 0) {
      seenIdsRef.current = new Set()
      heightsRef.current.clear()
      setExpanded((prev) => (prev.size ? new Set() : prev))
      setPendingCount(0)
      prevEntriesRef.current = entries
      wasFollowingRef.current = isFollowing
      return
    }
    if (isFollowing) {
      seenIdsRef.current = null
      setPendingCount((prev) => (prev === 0 ? prev : 0))
      prevEntriesRef.current = entries
      wasFollowingRef.current = true
      return
    }
    if (seenIdsRef.current === null) {
      const baseline = wasFollowingRef.current ? prevEntriesRef.current : entries
      seenIdsRef.current = new Set(baseline.map((entry) => entry.id))
    }
    prevEntriesRef.current = entries
    wasFollowingRef.current = false
    let unseen = 0
    for (const entry of filtered) {
      if (!seenIdsRef.current.has(entry.id)) unseen++
    }
    setPendingCount((prev) => (prev === unseen ? prev : unseen))
  }, [entries, filtered, isFollowing])

  const lastEntryId = filtered.length > 0 ? filtered[filtered.length - 1].id : ''

  // Stick to the newest entry while following, or measure bottom state when not following.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    if (isFollowing) {
      scrollToBottom()
      return
    }
    expandingRef.current = false
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    const near = dist <= BOTTOM_TOLERANCE
    setAtBottom((prev) => (prev === near ? prev : near))
  }, [isFollowing, filtered.length, lastEntryId])

  // Keep bottom pinned when fonts load or viewport resizes while following.
  useEffect(() => {
    if (!isFollowing || typeof ResizeObserver === 'undefined') return
    const list = listRef.current
    const el = viewportRef.current
    if (!list || !el) return
    const observer = new ResizeObserver(() => {
      if (expandingRef.current) {
        expandingRef.current = false
        return
      }
      const nextTarget = Math.max(0, el.scrollHeight - el.clientHeight)
      if (Math.abs(el.scrollTop - nextTarget) > BOTTOM_TOLERANCE) {
        programmaticTargetRef.current = nextTarget
        el.scrollTop = nextTarget
        lastScrollTopRef.current = el.scrollTop
        clearProgrammaticSoon()
      }
    })
    observer.observe(list)
    observer.observe(el)
    return () => observer.disconnect()
  }, [isFollowing, filtered.length > 0])

  // Restrained, throttled announcements when new entries arrive after mount.
  useEffect(() => {
    const prev = prevEntryCountRef.current
    prevEntryCountRef.current = entries.length
    if (!mountedRef.current || entries.length <= prev) return
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - lastBurstAnnounceRef.current < 1000) return
    lastBurstAnnounceRef.current = now
    const added = entries.length - prev
    const latest = entries[entries.length - 1]
    if (added === 1 && latest?.level === 'error') {
      announce('1 new error entry')
    } else if (added === 1 && latest?.level === 'warning') {
      announce('1 new warning entry')
    } else {
      announce(`${added} new ${added === 1 ? 'entry' : 'entries'}`)
    }
  }, [entries])

  // Debounced filter result announcement.
  useEffect(() => {
    if (!mountedRef.current) return
    if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current)
    announceTimerRef.current = window.setTimeout(() => {
      announceTimerRef.current = null
      if (!isFiltered) return
      if (filtered.length === 0) announce('No matching entries')
      else announce(`Showing ${filtered.length} of ${entries.length} entries`)
    }, 350)
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current)
        announceTimerRef.current = null
      }
    }
  }, [filtered.length, entries.length, isFiltered, trimmedQuery, levels])

  function processScroll() {
    scrollFrameRef.current = null
    const el = viewportRef.current
    if (!el) return
    const {
      entries: allEntries,
      isFollowing: following,
      windowed: isWin,
      windowScroll: curWinScroll,
      setFollowing: commitFollowing,
    } = stateRef.current
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = dist <= BOTTOM_TOLERANCE

    if (programmaticTargetRef.current !== null) {
      if (nearBottom) {
        programmaticTargetRef.current = null
        lastScrollTopRef.current = el.scrollTop
        setAtBottom((prev) => (prev ? prev : true))
        return
      }
      programmaticTargetRef.current = null
    }

    const scrolledUp = el.scrollTop < lastScrollTopRef.current - 1
    lastScrollTopRef.current = el.scrollTop
    setAtBottom((prev) => (prev === nearBottom ? prev : nearBottom))

    if (isWin) {
      const currentWin = curWinScroll ?? el.scrollTop
      if (
        Math.abs(el.scrollTop - currentWin) >= ESTIMATED_ROW_HEIGHT * 4 ||
        el.scrollTop <= 4 ||
        nearBottom
      ) {
        setWindowScroll(el.scrollTop)
      }
    }

    if (following && scrolledUp && !nearBottom) {
      seenIdsRef.current = new Set(allEntries.map((entry) => entry.id))
      commitFollowing(false)
      announce('Following paused')
    } else if (!following && nearBottom && !scrolledUp) {
      seenIdsRef.current = null
      setPendingCount(0)
      commitFollowing(true)
      announce('Following latest entries')
    }
  }

  function handleScroll() {
    if (typeof window === 'undefined') {
      processScroll()
      return
    }
    if (scrollFrameRef.current === null) {
      scrollFrameRef.current = window.requestAnimationFrame(processScroll)
    }
  }

  function jumpToLatest() {
    seenIdsRef.current = null
    setPendingCount(0)
    setFollowing(true)
    scrollToBottom()
    announce('Following latest entries')
  }

  function toggleLevel(level: LogLevel) {
    setLevels((prev) => {
      const next = new Set(prev)
      if (next.has(level)) next.delete(level)
      else next.add(level)
      if (next.size === LEVELS.length) next.clear()
      return next
    })
  }

  function resetFilters() {
    setQuery('')
    setLevels(new Set())
    searchRef.current?.focus()
    announce(`Showing all ${entries.length} entries`)
  }

  const toggleExpand = useCallback((id: string) => {
    if (stateRef.current.isFollowing) expandingRef.current = true
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && query.length > 0) {
      event.preventDefault()
      event.stopPropagation()
      setQuery('')
    }
  }

  const measureRow = useCallback((id: string, node: HTMLLIElement) => {
    const h = Math.round(node.getBoundingClientRect().height)
    if (h <= 0) return
    const prev = heightsRef.current.get(id)
    if (prev !== undefined && Math.abs(prev - h) < 1) return
    heightsRef.current.set(id, h)
    if (measureFrameRef.current === null && typeof window !== 'undefined') {
      measureFrameRef.current = window.requestAnimationFrame(() => {
        measureFrameRef.current = null
        setMeasureTick((tick) => tick + 1)
      })
    }
  }, [])

  const showJump = filtered.length > 0 && !isFollowing && (!atBottom || pendingCount > 0)
  const countText = isFiltered ? `${filtered.length}/${entries.length}` : String(entries.length)
  const countSr = isFiltered
    ? `${filtered.length} of ${entries.length} entries match`
    : `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`

  return (
    <div className="iris ir-log-viewer" role="region" aria-label={label}>
      <div className="ir-log-viewer-header">
        <div
          className="ir-log-viewer-search"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('button')) return
            searchRef.current?.focus()
          }}
        >
          <Search size={13} aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            placeholder="Filter logs…"
            aria-label={`Filter ${label}`}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          <span className="ir-log-viewer-count" aria-hidden>
            {countText}
          </span>
          <span className="ir-sr">{countSr}</span>
          {query.length > 0 && (
            <button
              type="button"
              {...pressFeedback}
              className="ir-log-viewer-clear-query"
              aria-label="Clear filter"
              onClick={() => {
                setQuery('')
                searchRef.current?.focus()
              }}
            >
              <span>
                <X size={12} aria-hidden />
              </span>
            </button>
          )}
        </div>

        <div className="ir-log-viewer-levels" role="group" aria-label={`Filter ${label} by level`}>
          <button
            type="button"
            {...pressFeedback}
            className="ir-log-viewer-level-btn"
            aria-pressed={levels.size === 0}
            onClick={() => setLevels(new Set())}
          >
            <span className="ir-contact">All</span>
          </button>
          {LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              {...pressFeedback}
              className="ir-log-viewer-level-btn"
              data-level={level}
              aria-pressed={levels.has(level)}
              onClick={() => toggleLevel(level)}
            >
              <span className="ir-contact">{LEVEL_FILTER_LABEL[level]}</span>
            </button>
          ))}
        </div>

        {onClear && (
          <ActionKey
            className="ir-log-viewer-clear"
            aria-label={`Clear ${label}`}
            disabled={entries.length === 0}
            onClick={() => {
              onClear()
              announce('Log cleared')
            }}
          >
            <Trash2 size={14} aria-hidden />
          </ActionKey>
        )}
      </div>

      <div className="ir-log-viewer-body">
        <div
          ref={viewportRef}
          className="ir-log-viewer-viewport"
          role="log"
          aria-live="off"
          aria-label={`${label} entries`}
          tabIndex={0}
          style={{ height: viewportHeight }}
          onScroll={handleScroll}
        >
          {filtered.length > 0 ? (
            <ol
              ref={listRef}
              className="ir-log-viewer-list"
              style={windowed ? { paddingTop: padTop, paddingBottom: padBottom } : undefined}
            >
              {visibleRows.map((entry) => (
                <LogRow
                  key={entry.id}
                  entry={entry}
                  baseId={baseId}
                  isOpen={Boolean(entry.detail) && expanded.has(entry.id)}
                  windowed={windowed}
                  needle={trimmedQuery}
                  onToggle={toggleExpand}
                  onMeasure={measureRow}
                />
              ))}
            </ol>
          ) : (
            <div className="ir-log-viewer-empty">
              {entries.length === 0 ? (
                empty ?? 'No log entries'
              ) : (
                <>
                  <span>No matching entries</span>
                  <button
                    type="button"
                    {...pressFeedback}
                    className="ir-log-viewer-reset"
                    onClick={resetFilters}
                  >
                    <span className="ir-contact">Reset filters</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {showJump && (
          <button
            type="button"
            {...pressFeedback}
            className="ir-log-viewer-jump"
            onClick={jumpToLatest}
          >
            <span className="ir-contact">
              <ArrowDown size={13} aria-hidden />
              <span>Jump to latest</span>
              {pendingCount > 0 && (
                <>
                  <span className="ir-sr">, </span>
                  <span className="ir-log-viewer-jump-count">{pendingCount} new</span>
                </>
              )}
            </span>
          </button>
        )}
      </div>

      <div className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </div>
    </div>
  )
}
