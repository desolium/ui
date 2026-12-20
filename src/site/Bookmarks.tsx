import { createContext, useContext, useState, type ReactNode } from 'react'
import Bookmark from 'lucide-react/icons/bookmark'
import { components, type Entry } from '../catalog'
import { pressFeedback } from '../kit/press'
import { saved, save } from './preferences'

const SavedContext = createContext<{ savedIds: string[]; toggle: (slug: Entry['slug']) => void }>({
  savedIds: [],
  toggle: () => {},
})
export const useSaved = () => useContext(SavedContext)
export function Bookmarks({ children }: { children: ReactNode }) {
  const [savedIds, update] = useState(() => {
    const ids = saved('bookmarks')?.split(',')
    return components.map((c) => c.slug).filter((id) => ids?.includes(id))
  })
  function toggle(slug: Entry['slug']) {
    const next = savedIds.includes(slug) ? savedIds.filter((id) => id !== slug) : [...savedIds, slug]
    update(next)
    save('bookmarks', next.join(','))
  }
  return <SavedContext.Provider value={{ savedIds, toggle }}>{children}</SavedContext.Provider>
}
export function BookmarkButton({ entry }: { entry: Entry }) {
  const { savedIds, toggle } = useSaved()
  const selected = savedIds.includes(entry.slug)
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
}
