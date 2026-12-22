import {
  Fragment,
  memo,
  startTransition,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import Bookmark from 'lucide-react/icons/bookmark'
import SearchX from 'lucide-react/icons/search-x'
import { SearchField, Select } from '../kit'
import { pressFeedback } from '../kit/press'
import summaries from 'virtual:iris-summaries'
import { categories, componentGroups, latest, type Entry } from '../catalog'
import { DemoBoundary } from './DemoBoundary'
import { demos, room } from './more-demos'
import { BookmarkButton, useSaved } from './Bookmarks'
import { AgentCopy } from './AgentCopy'
import { prefetchPage } from './pages'
import { SelectionMarker } from './SelectionMarker'
import { navigate, useQuery } from './router'

// Cache measured tile heights across SPA visits, category switches and search clears.
// Keyed by gallery width so a viewport resize never reuses stale heights.
let cachedWidth = 0
const tileHeights = new Map<string, number>()

function recordTileHeights(node: HTMLDivElement | null) {
  if (!node) return
  const width = Math.round(node.clientWidth)
  if (width <= 0) return
  if (cachedWidth !== width) {
    cachedWidth = width
    tileHeights.clear()
  }
  for (const child of node.children) {
    if (child instanceof HTMLElement && child.classList.contains('tile') && child.id) {
      const sample = child.querySelector('.sample')
      if (sample && sample.childElementCount > 0) {
        const h = Math.round(child.offsetHeight)
        if (h > 0) tileHeights.set(child.id, h)
      }
    }
  }
}

function initialViewportWindow(items: readonly Entry[], grouped: boolean): Set<string> | null {
  if (items.length <= 24 || cachedWidth <= 0) return null
  for (const entry of items) {
    if (!tileHeights.has(entry.slug)) return null
  }
  const cols = cachedWidth <= 625 ? 1 : cachedWidth <= 898 ? 2 : 3
  const targetY = typeof history.state?.scroll === 'number' ? history.state.scroll : window.scrollY
  const viewH = window.innerHeight || 800
  const minY = Math.max(0, targetY - 400)
  const maxY = targetY + viewH + 500

  const active = new Set<string>()
  let y = 0
  let i = 0
  while (i < items.length) {
    if (grouped && items[i].group !== items[i - 1]?.group) {
      y += i === 0 ? 40 : 64
    }
    const groupName = items[i].group
    let rowHeight = 0
    const rowStart = i
    let count = 0
    while (i < items.length && count < cols && (!grouped || items[i].group === groupName)) {
      rowHeight = Math.max(rowHeight, tileHeights.get(items[i].slug) ?? 208)
      i++
      count++
    }
    const rowTop = y
    const rowBottom = y + rowHeight
    if (rowBottom >= minY && rowTop <= maxY) {
      for (let k = rowStart; k < i; k++) active.add(items[k].slug)
    }
    y = rowBottom + 16
  }
  if (!active.size) {
    for (let k = 0; k < Math.min(18, items.length); k++) active.add(items[k].slug)
  }
  return active
}

export const Tile = memo(function Tile({
  entry,
  heading: Heading = 'h2',
  mounted = true,
  reservedHeight,
}: {
  entry: Entry
  heading?: 'h2' | 'h3'
  mounted?: boolean
  reservedHeight?: number
}) {
  const Demo = demos[entry.slug]
  const route = '/components/' + entry.slug
  return (
    <article
      className="tile"
      id={entry.slug}
      style={reservedHeight ? { minHeight: reservedHeight } : undefined}
    >
      <header>
        <Heading>
          <a
            href={route}
            onPointerEnter={() => prefetchPage(route)}
            onFocus={() => prefetchPage(route)}
          >
            {entry.name}
            {latest.has(entry.slug) && <span className="new-mark">New</span>}
            <ArrowUpRight size={16} />
          </a>
        </Heading>
        <div className="tile-actions">
          <BookmarkButton entry={entry} />
          <AgentCopy entry={entry} compact />
        </div>
      </header>
      <div className="stage">
        <div className="sample" style={{ minHeight: room[entry.slug] }}>
          {mounted && (
            <DemoBoundary>
              <Demo />
            </DemoBoundary>
          )}
        </div>
      </div>
    </article>
  )
})

const ordered: Entry[] = componentGroups.flatMap((group) => group.items)
// The sentence under each title lets a search find a control by its purpose.
const haystack = Object.fromEntries(
  ordered.map((e) => [
    e.slug,
    [e.name, e.symbol, e.group, e.slug, summaries[e.slug]].join(' ').toLowerCase(),
  ])
)
const groups = ['All', ...categories]
const groupOptions = groups.map((value) => ({ value, label: value }))

function filterEntries(pool: readonly Entry[], group: string, text: string) {
  const trimmed = text.toLowerCase().trim()
  const terms = trimmed ? trimmed.split(/\s+/) : null
  return pool.filter(
    (e) =>
      (group === 'All' || group === e.group) &&
      (!terms || terms.every((term) => haystack[e.slug].includes(term)))
  )
}

export function Library({ onlySaved }: { onlySaved: boolean }) {
  const params = useQuery()
  const { savedIds, savedSet } = useSaved()
  const urlQuery = params.get('q') ?? ''
  const [inputQuery, setInputQuery] = useState(urlQuery)
  const deferredQuery = useDeferredValue(inputQuery)
  const group = groups.find((g) => g === params.get('group')) ?? 'All'
  const search = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLDivElement>(null)

  // Keep the search field aligned with browser Back/Forward and link navigations.
  useEffect(() => {
    const syncQuery = () => setInputQuery(new URLSearchParams(location.search).get('q') ?? '')
    window.addEventListener('popstate', syncQuery)
    window.addEventListener('iris:navigate', syncQuery)
    return () => {
      window.removeEventListener('popstate', syncQuery)
      window.removeEventListener('iris:navigate', syncQuery)
    }
  }, [])

  useEffect(() => {
    function focus(e: KeyboardEvent) {
      if (e.key !== '/' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      if (
        e.target instanceof Element &&
        e.target.closest('input,textarea,[contenteditable],[role=dialog][data-state=open]')
      )
        return
      if (document.querySelector('[role=dialog][data-state=open]')) return
      e.preventDefault()
      search.current?.focus()
    }
    document.addEventListener('keydown', focus)
    return () => document.removeEventListener('keydown', focus)
  }, [])

  function updateQuery(text: string) {
    if (!text.trim() && inputQuery.trim() && group === 'All') {
      const warm = initialViewportWindow(filterEntries(pool, group, ''), !onlySaved)
      if (warm) setHydrated(warm)
    }
    setInputQuery(text)
    const next = new URL(location.href)
    if (text) next.searchParams.set('q', text)
    else next.searchParams.delete('q')
    if (group !== 'All') next.searchParams.set('group', group)
    else next.searchParams.delete('group')
    if (next.href !== location.href) history.replaceState(history.state, '', next)
  }

  function filter(text: string, category: string) {
    const node = gallery.current
    if (node && !node.hasAttribute('data-settled')) recordTileHeights(node)
    const nextVisible = filterEntries(pool, category, text)
    if (nextVisible.length > 24 && visible.length <= 24) {
      const warm = initialViewportWindow(nextVisible, !onlySaved && category === 'All' && !text.trim())
      if (warm) setHydrated(warm)
    }
    setInputQuery(text)
    const next = new URL(location.pathname, location.origin)
    if (text) next.searchParams.set('q', text)
    if (category !== 'All') next.searchParams.set('group', category)
    navigate(next.href, category === group)
  }

  function focusAfterRemoval(event: MouseEvent) {
    if (event.detail || !(event.target instanceof Element)) return
    const tile = event.target.closest('.bookmark')?.closest('.tile')
    if (!tile) return
    const neighbor = tile.nextElementSibling ?? tile.previousElementSibling
    const next = neighbor?.querySelector<HTMLButtonElement>('.bookmark') ?? search.current
    next?.focus({ preventScroll: true })
  }

  const pool = useMemo(
    () => (onlySaved ? ordered.filter((e) => savedSet.has(e.slug)) : ordered),
    [onlySaved, savedSet]
  )
  const visible = useMemo(
    () => filterEntries(pool, group, deferredQuery),
    [pool, group, deferredQuery]
  )
  // Headings and tiles share one grid, so filtering keeps the state of a tile.
  const grouped = !onlySaved && group === 'All' && !deferredQuery.trim()
  const groupCounts = useMemo(() => {
    if (!grouped) return null
    const counts = new Map<string, number>()
    for (const e of visible) counts.set(e.group, (counts.get(e.group) ?? 0) + 1)
    return counts
  }, [grouped, visible])

  // When returning via Back, switching back to All or clearing search, every tile's
  // height is already cached. Mount the visible viewport synchronously on frame 1 so
  // scroll restoration lands on the exact pixel, then hydrate offscreen tiles in
  // non-blocking batches.
  const [hydrated, setHydrated] = useState<ReadonlySet<string> | null>(() =>
    initialViewportWindow(visible, grouped)
  )

  const allMounted = useMemo(() => {
    if (!hydrated) return true
    for (const e of visible) {
      if (!hydrated.has(e.slug)) return false
    }
    return true
  }, [hydrated, visible])

  // Hydrate tiles entering/near the viewport immediately, and remaining offscreen tiles
  // in smooth animation-frame batches so clicks, typing and scrolling stay responsive.
  useEffect(() => {
    if (!hydrated || allMounted) return
    const node = gallery.current
    let frame = 0
    let observer: IntersectionObserver | undefined

    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const hit: string[] = []
          for (const entry of entries) {
            if (entry.isIntersecting && entry.target.id) hit.push(entry.target.id)
          }
          if (!hit.length) return
          startTransition(() => {
            setHydrated((prev) => {
              if (!prev) return prev
              let changed = false
              const next = new Set(prev)
              for (const id of hit) {
                if (!next.has(id)) {
                  next.add(id)
                  changed = true
                }
              }
              return changed ? next : prev
            })
          })
        },
        { rootMargin: '500px 0px' }
      )
      for (const child of node.children) {
        if (child instanceof HTMLElement && child.classList.contains('tile') && child.id && !hydrated.has(child.id)) {
          observer.observe(child)
        }
      }
    }

    const pump = () => {
      frame = requestAnimationFrame(() => {
        startTransition(() => {
          setHydrated((prev) => {
            if (!prev) return prev
            const pending: string[] = []
            for (const entry of visible) {
              if (!prev.has(entry.slug)) {
                pending.push(entry.slug)
                if (pending.length >= 12) break
              }
            }
            if (!pending.length) return null
            const next = new Set(prev)
            for (const slug of pending) next.add(slug)
            return next.size >= visible.length ? null : next
          })
        })
      })
    }
    pump()

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [hydrated, allMounted, visible])

  // Record exact heights before unmounting only when not already settled and cached.
  // Reading offsetHeight on settled content-visibility:auto tiles would force a full un-skip reflow.
  useLayoutEffect(() => {
    const node = gallery.current
    return () => {
      if (node && !node.hasAttribute('data-settled')) recordTileHeights(node)
    }
  }, [])

  // Every preview renders once before the ones outside the window may be skipped.
  // Going back to a scroll position therefore lands on the same row.
  const visibleCount = visible.length
  useEffect(() => {
    const node = gallery.current
    if (!node) return
    if (!allMounted) {
      delete node.dataset.settled
      return
    }
    // Re-measure when the gallery grows (e.g. clearing search or returning to All)
    // so newly mounted tiles never get stuck at the fallback intrinsic height.
    delete node.dataset.settled
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        recordTileHeights(node)
        node.dataset.settled = ''
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [group, onlySaved, visibleCount, allMounted])

  const useWarmReserve = !allMounted

  return (
    <div className="library">
      <div className="section-heading layout-enter">
        <h1 className="page-title">
          {onlySaved ? 'Saved' : 'Components'} <span>{visible.length}</span>
        </h1>
        <a href={onlySaved ? '/components' : '/saved'} className="saved-link">
          <Bookmark size={15} fill={onlySaved ? 'currentColor' : 'none'} />
          {onlySaved ? 'All components' : 'Saved'} {!onlySaved && !!savedIds.length && savedIds.length}
        </a>
        <div className="find-components">
          <SearchField
            ref={search}
            label="Filter components"
            placeholder="Filter components…"
            shortcut="/"
            value={inputQuery}
            onValueChange={updateQuery}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                const immediate = filterEntries(pool, group, inputQuery)
                if (immediate.length === 1) navigate('/components/' + immediate[0].slug)
              }
            }}
          />
          <Select
            label="Category"
            value={group}
            options={groupOptions}
            onValueChange={(g) => filter(inputQuery, g)}
          />
        </div>
      </div>
      <div className="filters layout-enter" role="group" aria-label="Category">
        <SelectionMarker value={group} />
        {groups.map((g) => (
          <button
            {...pressFeedback}
            key={g}
            aria-pressed={g === group}
            onClick={() => filter(inputQuery, g)}
          >
            <span>{g}</span>
          </button>
        ))}
      </div>
      <span role="status" className="ir-sr">
        {visible.length} {visible.length === 1 ? 'component' : 'components'}
      </span>
      {visible.length ? (
        <div
          ref={gallery}
          className="gallery gallery-enter"
          onClickCapture={onlySaved ? focusAfterRemoval : undefined}
        >
          {visible.map((entry, i) => (
            <Fragment key={entry.slug}>
              {grouped && entry.group !== visible[i - 1]?.group && (
                <h2 className="group-title" id={'group-' + entry.group.toLowerCase()}>
                  {entry.group} <span>{groupCounts?.get(entry.group) ?? 0}</span>
                </h2>
              )}
              <Tile
                entry={entry}
                heading={grouped ? 'h3' : 'h2'}
                mounted={!hydrated || hydrated.has(entry.slug)}
                reservedHeight={useWarmReserve ? tileHeights.get(entry.slug) : undefined}
              />
            </Fragment>
          ))}
        </div>
      ) : onlySaved && !pool.length ? (
        <div className="empty layout-enter">
          <Bookmark size={24} />
          <h2>No saved components</h2>
          <p>Use the bookmark on a preview to keep it here.</p>
          <a {...pressFeedback} className="nav-cta" href="/components">
            Browse components
          </a>
        </div>
      ) : (
        <div className="empty layout-enter">
          <SearchX size={28} />
          <h2>No matching components</h2>
          <button
            {...pressFeedback}
            className="nav-cta"
            onClick={() => {
              filter('', 'All')
              search.current?.focus()
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  )
}
