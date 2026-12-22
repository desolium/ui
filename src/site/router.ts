import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { docList } from '../catalog'

const docByRoute = new Map(docList.map((d) => [d.route, d]))
const paths = new Set(['/', '/saved', '/components', ...docByRoute.keys()])
const normalize = (path: string) => {
  const clean = path.replace(/\/+$/, '') || '/'
  return clean === '/docs' ? '/docs/getting-started' : clean
}
const readPath = () => normalize(location.pathname)
const readSearch = () => location.search

// Pages swap inside one document, so the browser cannot restore their scroll
// position by itself. Store it with each history entry instead.
history.scrollRestoration = 'manual'
let settle = 0
function rememberScroll() {
  clearTimeout(settle)
  history.replaceState({ ...history.state, scroll: window.scrollY }, '')
}
window.addEventListener(
  'scroll',
  () => {
    clearTimeout(settle)
    settle = window.setTimeout(rememberScroll, 120)
  },
  { passive: true }
)
// The entry has already changed when Back fires. Drop a pending write.
window.addEventListener('popstate', () => clearTimeout(settle))
window.addEventListener('pagehide', rememberScroll)

function subscribe(update: () => void) {
  window.addEventListener('popstate', update)
  window.addEventListener('iris:navigate', update)
  return () => {
    window.removeEventListener('popstate', update)
    window.removeEventListener('iris:navigate', update)
  }
}

export function navigate(href: string, replace = false) {
  const url = new URL(href, location.href)
  if (location.href === url.href) {
    if (!url.hash) window.scrollTo(0, 0)
    return
  }
  if (replace) history.replaceState(history.state, '', url)
  else {
    rememberScroll()
    history.pushState(null, '', url)
  }
  window.dispatchEvent(new Event('iris:navigate'))
}

// The URL is the single source of truth, including Back between two filters
// on the same page. A keystroke never resets the page or steals focus.
export function useQuery() {
  return new URLSearchParams(useSyncExternalStore(subscribe, readSearch))
}

export function usePath() {
  const path = useSyncExternalStore(subscribe, readPath)
  const previous = useRef(path)
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return
      const a = e.target instanceof Element ? e.target.closest('a') : null
      if (
        !a ||
        a.target ||
        a.hasAttribute('download') ||
        a.origin !== location.origin ||
        !paths.has(normalize(a.pathname))
      )
        return
      if (location.pathname === a.pathname && a.hash) return
      e.preventDefault()
      navigate(a.href)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
  useLayoutEffect(() => {
    const title =
      docByRoute.get(path)?.name ??
      (path === '/'
        ? 'React UI kit'
        : path === '/components'
          ? 'Components'
          : path === '/saved'
            ? 'Saved'
            : 'Page not found')
    document.title = title + ' · Iris'
    const target = document.getElementById(location.hash.slice(1))
    const position: unknown = history.state?.scroll
    if (typeof position === 'number') window.scrollTo(0, position)
    else if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
    if (previous.current !== path) {
      previous.current = path
      document.querySelector('main')?.focus({ preventScroll: true })
    }
  }, [path])
  return path
}
