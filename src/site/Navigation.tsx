import { memo, useLayoutEffect, useRef, useState } from 'react'
import Accessibility from 'lucide-react/icons/accessibility'
import Blend from 'lucide-react/icons/blend'
import Bookmark from 'lucide-react/icons/bookmark'
import BookOpen from 'lucide-react/icons/book-open'
import ChevronDown from 'lucide-react/icons/chevron-down'
import House from 'lucide-react/icons/house'
import Layers from 'lucide-react/icons/layers'
import LayoutGrid from 'lucide-react/icons/layout-grid'
import Menu from 'lucide-react/icons/menu'
import Terminal from 'lucide-react/icons/terminal'
import { componentGroups, guidePages } from '../catalog'
import { Popover } from '../kit'
import { pressFeedback } from '../kit/press'
import { useSaved } from './Bookmarks'
import { prefetchPage } from './pages'
import { SelectionMarker } from './SelectionMarker'
import './navigation.css'

const guideIcons = {
  'getting-started': BookOpen,
  foundations: Layers,
  motion: Blend,
  accessibility: Accessibility,
  agents: Terminal,
}

function IndexLinks({ path }: { path: string }) {
  const { savedIds } = useSaved()
  const selected = (url: string) => (path === url ? 'page' : undefined)
  return (
    <>
      <a href="/components" aria-current={selected('/components')}>
        <LayoutGrid size={16} />
        All components
      </a>
      <a href="/saved" aria-current={selected('/saved')}>
        <Bookmark size={16} />
        Saved {savedIds.length > 0 && <span>{savedIds.length}</span>}
      </a>
      <h2>Docs</h2>
      {guidePages.map((page) => {
        const Icon = guideIcons[page.slug]
        return (
          <a
            key={page.route}
            href={page.route}
            aria-current={selected(page.route)}
            onPointerEnter={() => prefetchPage(page.route)}
            onFocus={() => prefetchPage(page.route)}
          >
            <Icon size={16} />
            {page.name}
          </a>
        )
      })}
    </>
  )
}

const ComponentLinks = memo(function ComponentLinks({
  path,
  compact = false,
}: {
  path: string
  compact?: boolean
}) {
  return componentGroups.map((group) => (
    <details key={group.name} open={!compact || group.items.some((item) => item.route === path)}>
      <summary>
        {group.name}
        <ChevronDown size={14} />
      </summary>
      {group.items.map((item) => (
        <a
          key={item.route}
          href={item.route}
          aria-current={item.route === path ? 'page' : undefined}
          onPointerEnter={() => prefetchPage(item.route)}
          onFocus={() => prefetchPage(item.route)}
        >
          {item.name}
        </a>
      ))}
    </details>
  ))
})

export const Sidebar = memo(function Sidebar({ path }: { path: string }) {
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = panel.current
    const current = nav?.querySelector<HTMLElement>('[aria-current]')
    if (!nav || !current) return
    const group = current.closest('details')
    if (group) group.open = true
    // Scroll just the index, including when reappearing at desktop widths.
    function reveal() {
      if (!nav?.clientHeight || !current?.clientHeight) return
      const link = current.getBoundingClientRect()
      const view = nav.getBoundingClientRect()
      if (link.top < view.top + 12 || link.bottom > view.bottom - 12) {
        nav.scrollTop += link.top - view.top - (view.height - link.height) / 2
      }
    }
    reveal()
    let initialized = false
    const observer = new ResizeObserver(() => {
      if (!initialized) {
        initialized = true
        return
      }
      reveal()
    })
    observer.observe(nav)
    return () => observer.disconnect()
  }, [path])
  return (
    <nav className="sidebar" id="site-nav" aria-label="Components and documentation" ref={panel}>
      <IndexLinks path={path} />
      <ComponentLinks path={path} />
    </nav>
  )
})

export function Navigation({ path }: { path: string }) {
  const [open, setOpen] = useState(false)
  const { savedIds } = useSaved()
  const current = (route: string) => (route === path ? 'page' : undefined)
  const guide = guidePages.some((page) => page.route === path)

  return (
    <nav className="site-nav" aria-label="Main">
      <SelectionMarker value={path} />
      <a {...pressFeedback} href="/" aria-current={current('/')}>
        <span>Home</span>
      </a>
      <a
        {...pressFeedback}
        href="/components"
        aria-current={path.startsWith('/components/') ? 'location' : current('/components')}
      >
        <span>Components</span>
      </a>
      <Popover
        label="Documentation"
        align="center"
        open={open}
        onOpenChange={setOpen}
        trigger={
          <button {...pressFeedback} className="browse-docs" aria-current={guide ? 'location' : undefined}>
            <span>
              Docs
              <ChevronDown size={14} />
            </span>
            <Menu className="compact-menu" size={20} />
            <span className="ir-sr compact-menu">Navigation</span>
          </button>
        }
      >
        <nav
          className="link-menu browse-menu"
          aria-label="Browse Iris"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('a')) setOpen(false)
          }}
        >
          <a className="mobile-home" href="/" aria-current={current('/')}>
            <House size={16} />
            Home
          </a>
          <IndexLinks path={path} />
          <ComponentLinks path={path} compact />
        </nav>
      </Popover>
      <a {...pressFeedback} href="/saved" aria-current={current('/saved')}>
        <span>Saved</span>
        {!!savedIds.length && <span className="nav-count">{savedIds.length}</span>}
      </a>
    </nav>
  )
}
