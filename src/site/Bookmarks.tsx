import { createContext, memo, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import Bookmark from 'lucide-react/icons/bookmark'
import { components, type Entry } from '../catalog'
import { pressFeedback } from '../kit/press'
import { saved, save } from './preferences'

const SavedContext = createContext<{
  savedIds: string[]
  savedSet: ReadonlySet<string>
  toggle: (slug: Entry['slug']) => void
}>({
  savedIds: [],
  savedSet: new Set(),
  toggle: () => {},
})
export const useSaved = () => useContext(SavedContext)
export function Bookmarks({ children }: { children: ReactNode }) {
  const [savedIds, update] = useState(() => {
    const ids = saved('bookmarks')?.split(',')
    return components.map((c) => c.slug).filter((id) => ids?.includes(id))
  })
  const savedSet = useMemo(() => new Set<string>(savedIds), [savedIds])
  const toggle = useCallback((slug: Entry['slug']) => {
    update((prev) => {
      const next = prev.includes(slug) ? prev.filter((id) => id !== slug) : [...prev, slug]
      save('bookmarks', next.join(','))
      return next
    })
  }, [])
  const value = useMemo(() => ({ savedIds, savedSet, toggle }), [savedIds, savedSet, toggle])
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>
}
export const BookmarkButton = memo(function BookmarkButton({ entry }: { entry: Entry }) {
  const { savedSet, toggle } = useSaved()
  const selected = savedSet.has(entry.slug)
  const label = (selected ? 'Remove saved ' : 'Save ') + entry.name
  return (
    <button
      {...pressFeedback}
      className="bookmark icon-action"
      aria-label={label}
      title={label}
      aria-pressed={selected}
      onClick={() => toggle(entry.slug)}
    >
      <Bookmark key={String(selected)} size={15} fill={selected ? 'currentColor' : 'none'} />
    </button>
  )
})
