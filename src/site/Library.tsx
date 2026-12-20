import { Fragment, memo, useEffect, useRef, type MouseEvent } from 'react'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import Bookmark from 'lucide-react/icons/bookmark'
import SearchX from 'lucide-react/icons/search-x'
import { SearchField, Select } from '../kit'
import { pressFeedback } from '../kit/press'
import cards from 'virtual:iris-cards'
import { categories, componentGroups, latest, type Entry } from '../catalog'
import { DemoBoundary } from './DemoBoundary'
import { demos, room } from './more-demos'
import { BookmarkButton, useSaved } from './Bookmarks'
import { AgentCopy } from './AgentCopy'
import { SelectionMarker } from './SelectionMarker'
import { navigate, useQuery } from './router'

export const Tile = memo(function Tile({
  entry,
  heading: Heading = 'h2',
}: {
  entry: Entry
  heading?: 'h2' | 'h3'
}) {
  const Demo = demos[entry.slug]
  return (
    <article className="tile" id={entry.slug}>
      <header>
        <Heading>
          <a href={'/components/' + entry.slug}>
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
          <DemoBoundary>
            <Demo />
          </DemoBoundary>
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
    [e.name, e.symbol, e.group, e.slug, cards[e.slug].split('\n\n')[1]].join(' ').toLowerCase(),
  ])
)
const groups = ['All', ...categories]
const groupOptions = groups.map((value) => ({ value, label: value }))
export function Library({ onlySaved }: { onlySaved: boolean }) {
  const params = useQuery()
  const { savedIds } = useSaved()
  const query = params.get('q') ?? ''
  const group = groups.find((g) => g === params.get('group')) ?? 'All'
  const search = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLDivElement>(null)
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
  function filter(text: string, category: string) {
    if (text) params.set('q', text)
    else params.delete('q')
    if (category !== 'All') params.set('group', category)
    else params.delete('group')
    const next = new URL(location.pathname, location.origin)
    next.search = params.toString()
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
  const terms = query.toLowerCase().trim().split(/\s+/)
  const pool = ordered.filter((e) => !onlySaved || savedIds.includes(e.slug))
  const visible = pool.filter(
    (e) =>
      (group === 'All' || group === e.group) &&
      terms.every((term) => haystack[e.slug].includes(term))
  )
  // Headings and tiles share one grid, so filtering keeps the state of a tile.
  const grouped = !onlySaved && group === 'All' && !query.trim()

  // Every preview renders once before the ones outside the window may be skipped.
  // Going back to a scroll position therefore lands on the same row.
  const filled = visible.length > 0
  useEffect(() => {
    const node = gallery.current
    if (!node) return
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => (node.dataset.settled = ''))
    })
    return () => cancelAnimationFrame(frame)
  }, [group, onlySaved, filled])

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
            value={query}
            onValueChange={(text) => filter(text, group)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && visible.length === 1)
                navigate('/components/' + visible[0].slug)
            }}
          />
          <Select
            label="Category"
            value={group}
            options={groupOptions}
            onValueChange={(g) => filter(query, g)}
          />
        </div>
      </div>
      <div className="filters layout-enter" role="group" aria-label="Category">
        <SelectionMarker value={group} />
        {groups.map((g) => (
          <button {...pressFeedback} key={g} aria-pressed={g === group} onClick={() => filter(query, g)}>
            <span>{g}</span>
          </button>
        ))}
      </div>
      <span role="status" className="ir-sr">
        {visible.length} {visible.length === 1 ? 'component' : 'components'}
      </span>
      {visible.length ? (
        <div
          key={group}
          ref={gallery}
          className="gallery layout-enter"
          onClickCapture={onlySaved ? focusAfterRemoval : undefined}
        >
          {visible.map((entry, i) => (
            <Fragment key={entry.slug}>
              {grouped && entry.group !== visible[i - 1]?.group && (
                <h2 className="group-title" id={'group-' + entry.group.toLowerCase()}>
                  {entry.group} <span>{visible.filter((e) => e.group === entry.group).length}</span>
                </h2>
              )}
              <Tile entry={entry} heading={grouped ? 'h3' : 'h2'} />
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
