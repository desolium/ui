import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from 'react'
import { softenSelection } from './choice'
import { pressFeedback } from './press'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const MARKER_BASE_HEIGHT = 20

export interface TocItem {
  id: string
  label: string
  depth?: number
}

export interface TableOfContentsProps {
  label: string
  items: readonly TocItem[]
  container?: RefObject<HTMLElement | null>
  offset?: number
  activeId?: string
  onActiveChange?: (id: string) => void
}

function findSection(id: string, root: HTMLElement | null) {
  if (!id) return null
  if (root) {
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id
    try {
      const inside = root.querySelector<HTMLElement>('#' + escaped)
      if (inside) return inside
    } catch {
      // Ignore invalid selector syntax and fall back to getElementById.
    }
  }
  return document.getElementById(id)
}

function isMotionReduced(node: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  return Boolean(
    node?.closest('[data-motion="reduced"]') ||
      document.documentElement.dataset.motion === 'reduced' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
}

export function TableOfContents({
  label,
  items,
  container,
  offset = 0,
  activeId,
  onActiveChange,
}: TableOfContentsProps) {
  const [localId, setLocalId] = useState(() => items[0]?.id ?? '')
  const validLocal = items.some((item) => item.id === localId) ? localId : (items[0]?.id ?? '')
  const active = activeId ?? validLocal

  const navRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const markerRef = useRef<HTMLSpanElement>(null)
  const linksRef = useRef(new Map<string, HTMLAnchorElement>())
  const markerReadyRef = useRef(false)
  const lastMarkerRef = useRef<{ top: number; height: number } | null>(null)

  const activeRef = useRef(active)
  activeRef.current = active
  const activeIdRef = useRef(activeId)
  activeIdRef.current = activeId
  const onActiveChangeRef = useRef(onActiveChange)
  onActiveChangeRef.current = onActiveChange
  const itemsRef = useRef(items)
  itemsRef.current = items

  const itemIdsKey = items.map((item) => item.id).join('\0')
  const layoutKey = items.map((item) => item.id + ':' + item.label + ':' + (item.depth ?? '')).join('\0')

  const lockRef = useRef<{ targetTop: number; timer: number } | null>(null)

  function clearLock() {
    if (!lockRef.current) return
    window.clearTimeout(lockRef.current.timer)
    lockRef.current = null
  }

  function select(nextId: string) {
    if (!nextId || nextId === activeRef.current) return
    if (activeIdRef.current === undefined) {
      activeRef.current = nextId
      setLocalId(nextId)
    }
    onActiveChangeRef.current?.(nextId)
  }

  function placeMarker(animate: boolean) {
    const markerEl = markerRef.current
    if (!markerEl) return
    const link = linksRef.current.get(activeRef.current)
    if (!link) {
      delete markerEl.dataset.ready
      delete markerEl.dataset.animate
      markerReadyRef.current = false
      lastMarkerRef.current = null
      return
    }
    const top = link.offsetTop + 6
    const height = Math.max(12, link.offsetHeight - 12)
    const prev = lastMarkerRef.current
    if (prev && prev.top === top && prev.height === height) return
    if (markerReadyRef.current && animate) markerEl.dataset.animate = 'true'
    else delete markerEl.dataset.animate
    markerEl.style.setProperty('--ir-toc-y', `${top}px`)
    markerEl.style.setProperty('--ir-toc-scale', (height / MARKER_BASE_HEIGHT).toFixed(4))
    markerEl.dataset.ready = 'true'
    markerReadyRef.current = true
    lastMarkerRef.current = { top, height }
  }

  // Update the marker before paint without causing a second React render of the list.
  useBeforePaint(() => {
    placeMarker(true)
  }, [active, layoutKey])

  useBeforePaint(() => {
    const list = listRef.current
    if (!list || typeof ResizeObserver === 'undefined') return
    let rafId = 0
    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0
          placeMarker(false)
        })
      }
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(list)
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [layoutKey])

  useEffect(() => {
    if (!itemsRef.current.length) return
    const scroller = container ? container.current : null
    if (container && !scroller) return
    const target: EventTarget = scroller ?? window

    let rafId = 0
    const sectionCache = new Map<string, HTMLElement>()

    function resolveSection(id: string) {
      const cached = sectionCache.get(id)
      if (cached && cached.isConnected && (!scroller || scroller.contains(cached))) {
        return cached
      }
      const found = findSection(id, scroller)
      if (found) sectionCache.set(id, found)
      else sectionCache.delete(id)
      return found
    }

    function currentScrollTop() {
      return scroller ? scroller.scrollTop : window.scrollY
    }

    function syncActive() {
      rafId = 0
      const lock = lockRef.current
      if (lock) {
        const current = currentScrollTop()
        window.clearTimeout(lock.timer)
        if (Math.abs(current - lock.targetTop) <= 2) {
          lockRef.current = null
        } else {
          lock.timer = window.setTimeout(() => {
            lockRef.current = null
          }, 140)
        }
        return
      }

      const scrollTop = currentScrollTop()
      const maxScroll = scroller
        ? scroller.scrollHeight - scroller.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight
      const originTop = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0

      const present: { id: string; top: number }[] = []
      for (const item of itemsRef.current) {
        const section = resolveSection(item.id)
        if (!section) continue
        present.push({ id: item.id, top: section.getBoundingClientRect().top - originTop })
      }
      if (!present.length) return

      if (maxScroll > 1 && scrollTop >= maxScroll - 2) {
        select(present[present.length - 1].id)
        return
      }

      let next = present[0].id
      const threshold = offset + 8
      for (const entry of present) {
        if (entry.top <= threshold) next = entry.id
        else break
      }
      select(next)
    }

    function scheduleSync() {
      if (!rafId) rafId = window.requestAnimationFrame(syncActive)
    }

    function onScrollEnd() {
      clearLock()
    }

    function onManualInterrupt() {
      clearLock()
    }

    function onPointerInterrupt(event: Event) {
      if (event.target instanceof Node && navRef.current?.contains(event.target)) return
      clearLock()
    }

    syncActive()
    target.addEventListener('scroll', scheduleSync, { passive: true })
    target.addEventListener('scrollend', onScrollEnd, { passive: true })
    target.addEventListener('wheel', onManualInterrupt, { passive: true })
    target.addEventListener('touchstart', onManualInterrupt, { passive: true })
    target.addEventListener('pointerdown', onPointerInterrupt, { passive: true })
    target.addEventListener('keydown', onManualInterrupt, { passive: true })
    window.addEventListener('resize', scheduleSync, { passive: true })

    let scrollerObserver: ResizeObserver | undefined
    if (scroller && typeof ResizeObserver !== 'undefined') {
      scrollerObserver = new ResizeObserver(scheduleSync)
      scrollerObserver.observe(scroller)
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      clearLock()
      scrollerObserver?.disconnect()
      target.removeEventListener('scroll', scheduleSync)
      target.removeEventListener('scrollend', onScrollEnd)
      target.removeEventListener('wheel', onManualInterrupt)
      target.removeEventListener('touchstart', onManualInterrupt)
      target.removeEventListener('pointerdown', onPointerInterrupt)
      target.removeEventListener('keydown', onManualInterrupt)
      window.removeEventListener('resize', scheduleSync)
    }
  }, [itemIdsKey, container, offset])

  if (!items.length) return null

  const minDepth = items.reduce((min, item) => Math.min(min, item.depth ?? 0), items[0].depth ?? 0)

  function handleClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (!container && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) {
      return
    }
    event.preventDefault()
    select(id)

    const scroller = container ? container.current : null
    if (container && !scroller) return
    const section = findSection(id, scroller)
    if (!section) return

    const reduced = isMotionReduced(navRef.current)
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth'

    clearLock()

    if (scroller) {
      const currentTop = scroller.scrollTop
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      const originTop = scroller.getBoundingClientRect().top + scroller.clientTop
      const rawTop = currentTop + (section.getBoundingClientRect().top - originTop) - offset
      const top = Math.max(0, Math.min(maxScroll, rawTop))
      if (Math.abs(top - currentTop) > 2) {
        lockRef.current = {
          targetTop: top,
          timer: window.setTimeout(() => {
            lockRef.current = null
          }, reduced ? 80 : 900),
        }
        scroller.scrollTo({ top, behavior })
      }
      return
    }

    const currentTop = window.scrollY
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const top = Math.max(0, Math.min(maxScroll, currentTop + section.getBoundingClientRect().top - offset))
    if (Math.abs(top - currentTop) > 2) {
      lockRef.current = {
        targetTop: top,
        timer: window.setTimeout(() => {
          lockRef.current = null
        }, reduced ? 80 : 900),
      }
      window.scrollTo({ top, behavior })
    }
    try {
      window.history.replaceState(window.history.state, '', '#' + encodeURIComponent(id))
    } catch {
      // Ignore history restrictions in sandboxed frames or opaque origins.
    }
  }

  return (
    <nav ref={navRef} className="iris ir-table-of-contents" aria-label={label}>
      <div className="ir-table-of-contents-track">
        <span
          ref={markerRef}
          className="ir-table-of-contents-marker"
          aria-hidden
          onTransitionRun={softenSelection}
        >
          <span />
        </span>
        <ol ref={listRef} className="ir-table-of-contents-list">
          {items.map((item) => {
            const depth = Math.min(3, Math.max(0, (item.depth ?? minDepth) - minDepth))
            const isCurrent = active === item.id
            return (
              <li key={item.id}>
                <a
                  ref={(el) => {
                    if (el) linksRef.current.set(item.id, el)
                    else linksRef.current.delete(item.id)
                  }}
                  {...pressFeedback}
                  href={'#' + encodeURIComponent(item.id)}
                  className="ir-table-of-contents-link"
                  aria-current={isCurrent ? 'location' : undefined}
                  data-depth={depth || undefined}
                  style={depth ? ({ '--ir-toc-depth': depth } as CSSProperties) : undefined}
                  onClick={(event) => handleClick(event, item.id)}
                >
                  <span>{item.label}</span>
                </a>
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
