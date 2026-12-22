import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import * as Tools from 'radix-ui/toolbar'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Check from 'lucide-react/icons/check'
import Folder from 'lucide-react/icons/folder'
import FolderOpen from 'lucide-react/icons/folder-open'
import File from 'lucide-react/icons/file'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'
import { pressFeedback } from './press'
import type { Action } from './overlays'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

function reducedMotion(el: HTMLElement | null) {
  return (
    Boolean(el?.closest('[data-motion="reduced"]')) ||
    (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
}

interface Pages extends ValueProps<number> {
  label: string
}
export interface PaginationProps extends Pages {
  count: number
  disabled?: boolean
}
export function Pagination({ label, count, disabled, ...props }: PaginationProps) {
  const [page, set] = useValue(props, 1)
  const pages = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1
  const active = Number.isFinite(page) ? clamp(Math.round(page), 1, pages) : 1
  const first = clamp(active - 1, 1, Math.max(1, pages - 2))
  const prevRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  function stepPage(delta: -1 | 1) {
    const target = clamp(active + delta, 1, pages)
    if (target === active) return
    const atBoundary = (delta < 0 && target <= 1) || (delta > 0 && target >= pages)
    const activeEl = prevRef.current?.ownerDocument.activeElement
    const focused = delta < 0 ? activeEl === prevRef.current : activeEl === nextRef.current
    if (atBoundary && focused && pages > 1) {
      flushSync(() => set(target))
      if (delta < 0 && prevRef.current?.disabled) nextRef.current?.focus({ preventScroll: true })
      else if (delta > 0 && nextRef.current?.disabled) prevRef.current?.focus({ preventScroll: true })
    } else {
      set(target)
    }
  }

  return (
    <nav
      className="iris ir-center ir-pages"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <ActionKey
        ref={prevRef}
        aria-label="Previous page"
        disabled={disabled || active <= 1}
        onClick={() => stepPage(-1)}
      >
        <ChevronLeft size={16} aria-hidden />
      </ActionKey>
      {Array.from({ length: Math.min(3, pages) }, (_, i) => first + i).map((n) => (
        <ActionKey
          key={n}
          disabled={disabled}
          aria-label={'Page ' + n}
          aria-current={n === active ? 'page' : undefined}
          onClick={() => set(n)}
        >
          {n}
        </ActionKey>
      ))}
      <ActionKey
        ref={nextRef}
        aria-label="Next page"
        disabled={disabled || active >= pages}
        onClick={() => stepPage(1)}
      >
        <ChevronRight size={16} aria-hidden />
      </ActionKey>
      <span className="ir-value" aria-live="polite" aria-atomic="true">
        <span className="ir-sr">Page </span>
        {active} / {pages}
      </span>
    </nav>
  )
}

export interface StepsProps extends Pages {
  items: readonly string[]
  disabled?: boolean
}
export function Steps({ label, items, disabled, ...props }: StepsProps) {
  const [step, set] = useValue(props, 0)
  if (!items.length) return null
  const active = Number.isFinite(step) ? clamp(Math.round(step), 0, items.length - 1) : 0
  return (
    <nav aria-label={label} className="iris ir-steps" data-disabled={disabled || undefined}>
      <ol>
        {items.map((item, i) => {
          const done = i < active
          return (
            <li key={item + '-' + i} data-done={done}>
              <button
                {...pressFeedback}
                type="button"
                disabled={disabled}
                aria-current={active === i ? 'step' : undefined}
                data-done={done}
                onClick={() => set(i)}
              >
                <span className="ir-contact" aria-hidden>
                  {done ? <Check size={14} aria-hidden /> : i + 1}
                </span>
                <span className="ir-steps-label">{item}</span>
                {done && <span className="ir-sr">, completed</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export interface TreeNode {
  id: string
  label: string
  children?: readonly TreeNode[]
}
export interface TreeViewProps extends ValueProps<string> {
  label: string
  items: readonly TreeNode[]
  defaultExpanded?: readonly string[]
}
export function TreeView({ label, items, defaultExpanded = [], ...props }: TreeViewProps) {
  const [expanded, expand] = useState(() => new Set(defaultExpanded))
  const [selected, set] = useValue(props, '')
  const root = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const focusedIdRef = useRef(selected)
  const tabStopRef = useRef(0)

  const rows = useMemo(() => {
    const flat: { node: TreeNode; depth: number; parent?: string; pos: number; size: number }[] = []
    function visit(nodes: readonly TreeNode[], depth = 1, parent?: string) {
      nodes.forEach((node, i) => {
        flat.push({ node, depth, parent, pos: i + 1, size: nodes.length })
        if (node.children?.length && expanded.has(node.id)) visit(node.children, depth + 1, node.id)
      })
    }
    visit(items)
    return flat
  }, [items, expanded])

  const focusedIndex = rows.findIndex((r) => r.node.id === focusedIdRef.current)
  const selectedIndex = focusedIndex < 0 ? rows.findIndex((r) => r.node.id === selected) : focusedIndex
  const tab = Math.max(0, selectedIndex)

  useBeforePaint(() => {
    itemRefs.current.length = rows.length
    tabStopRef.current = tab
    if (rows[tab]) focusedIdRef.current = rows[tab].node.id
  }, [rows, tab])

  if (!rows.length) return null

  function setTabStop(index: number, id: string) {
    focusedIdRef.current = id
    const prev = tabStopRef.current
    if (prev !== index) {
      const prevEl = itemRefs.current[prev]
      if (prevEl) prevEl.tabIndex = -1
      const nextEl = itemRefs.current[index]
      if (nextEl) nextEl.tabIndex = 0
      tabStopRef.current = index
    }
  }

  function jump(index: number) {
    if (index < 0 || index >= rows.length) return
    setTabStop(index, rows[index].node.id)
    itemRefs.current[index]?.focus()
  }
  function toggleId(id: string) {
    expand((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function expandSiblings(parent?: string) {
    const siblings = rows.filter((r) => r.parent === parent && r.node.children?.length)
    if (!siblings.length) return
    expand((prev) => {
      const next = new Set(prev)
      for (const sibling of siblings) next.add(sibling.node.id)
      return next
    })
  }
  return (
    <div className="iris ir-tree" role="tree" aria-label={label} ref={root}>
      {rows.map(({ node, depth, parent, pos, size }, i) => {
        const branch = Boolean(node.children?.length)
        const open = expanded.has(node.id)
        const activate = () => {
          if (branch) toggleId(node.id)
          else set(node.id)
        }
        return (
          <button
            key={node.id}
            ref={(el) => {
              itemRefs.current[i] = el
            }}
            type="button"
            role="treeitem"
            {...pressFeedback}
            aria-level={depth}
            aria-posinset={pos}
            aria-setsize={size}
            tabIndex={tab === i ? 0 : -1}
            aria-expanded={branch ? open : undefined}
            aria-selected={selected === node.id}
            style={{ '--ir-indent': (depth - 1) * 16 + (branch ? 0 : 19) + 'px' } as CSSProperties}
            onFocus={() => setTabStop(i, node.id)}
            onClick={(e) => {
              e.currentTarget.focus()
              activate()
            }}
            onKeyDown={(e) => {
              if (e.altKey || e.ctrlKey || e.metaKey) return
              const rtl = Boolean(root.current?.matches(':dir(rtl)'))
              const openKey = rtl ? 'ArrowLeft' : 'ArrowRight'
              const closeKey = rtl ? 'ArrowRight' : 'ArrowLeft'
              if (e.key === 'ArrowDown') {
                jump(i + 1)
              } else if (e.key === 'ArrowUp') {
                jump(i - 1)
              } else if (e.key === 'Home') {
                jump(0)
              } else if (e.key === 'End') {
                jump(rows.length - 1)
              } else if (e.key === openKey) {
                if (branch) {
                  if (open) jump(i + 1)
                  else toggleId(node.id)
                }
              } else if (e.key === closeKey) {
                if (branch && open) toggleId(node.id)
                else if (parent) jump(rows.findIndex((r) => r.node.id === parent))
              } else if (e.key === '*') {
                expandSiblings(parent)
              } else if (e.key.length === 1 && e.key !== ' ') {
                const char = e.key.toLowerCase()
                for (let offset = 1; offset <= rows.length; offset++) {
                  const idx = (i + offset) % rows.length
                  if (rows[idx].node.label.toLowerCase().startsWith(char)) {
                    jump(idx)
                    break
                  }
                }
              } else {
                return
              }
              e.preventDefault()
            }}
          >
            <span className="ir-contact">
              {branch ? (
                <>
                  <ChevronRight size={13} aria-hidden />
                  {open ? <FolderOpen size={15} aria-hidden /> : <Folder size={15} aria-hidden />}
                </>
              ) : (
                <File size={15} aria-hidden />
              )}
            </span>
            <span className="ir-cut">{node.label}</span>
          </button>
        )
      })}
    </div>
  )
}

function readParentDir(el: HTMLElement | null): 'ltr' | 'rtl' {
  return el?.parentElement?.matches(':dir(rtl)') ? 'rtl' : 'ltr'
}

export interface ToolbarProps {
  label: string
  items: readonly (Action & { pressed?: boolean })[]
}
export function Toolbar({ label, items }: ToolbarProps) {
  const root = useRef<HTMLDivElement>(null)
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr')
  const syncDir = () => {
    const next = readParentDir(root.current)
    setDir((prev) => (prev === next ? prev : next))
  }
  useBeforePaint(syncDir, [])
  if (!items.length) return null
  return (
    <Tools.Root
      ref={root}
      dir={dir}
      loop
      className="iris ir-strip ir-toolbar"
      aria-label={label}
      onFocusCapture={syncDir}
      onPointerDownCapture={syncDir}
      onKeyDownCapture={(e) => {
        const nextDir = readParentDir(root.current)
        if (nextDir !== dir) flushSync(() => setDir(nextDir))
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
        const bar = root.current
        if (!bar) return
        const enabled = Array.from(bar.querySelectorAll<HTMLButtonElement>('button:enabled'))
        const index = enabled.indexOf(e.target as HTMLButtonElement)
        if (index < 0 || enabled.length < 2) return
        e.preventDefault()
        e.stopPropagation()
        const step = (e.key === 'ArrowRight') !== (nextDir === 'rtl') ? 1 : -1
        const target =
          e.key === 'Home'
            ? enabled[0]
            : e.key === 'End'
              ? enabled[enabled.length - 1]
              : enabled[(index + step + enabled.length) % enabled.length]
        target.focus()
      }}
    >
      {items.map((item, i) => (
        <Fragment key={item.label + '-' + i}>
          {i > 0 && item.divided && <Tools.Separator className="ir-toolbar-sep" />}
          <Tools.Button
            {...pressFeedback}
            className="ir-action"
            onClick={item.onSelect}
            disabled={item.disabled}
            data-danger={item.danger || undefined}
            title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
            aria-label={item.icon ? item.label : undefined}
            aria-pressed={item.pressed}
          >
            <span aria-hidden={item.icon ? true : undefined}>{item.icon ?? item.label}</span>
          </Tools.Button>
        </Fragment>
      ))}
    </Tools.Root>
  )
}

export interface CarouselProps extends Pages {
  items: readonly { label: string; content: ReactNode }[]
  loop?: boolean
}
export function Carousel({ items, label, loop = true, ...props }: CarouselProps) {
  const [value, set] = useValue(props, 0)
  const n = items.length
  const at = Number.isFinite(value) ? clamp(Math.round(value), 0, Math.max(0, n - 1)) : 0
  const [slideState, setSlideState] = useState({ at, enter: false })
  if (slideState.at !== at) {
    setSlideState({ at, enter: true })
  }
  const drag = useRef<{
    id: number
    startX: number
    active: boolean
    rtl: boolean
    reduced: boolean
  } | null>(null)
  const dragRaf = useRef(0)
  const pendingDrag = useRef<number | null>(null)
  const slideRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const prevRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  function clearDrag() {
    if (dragRaf.current) {
      window.cancelAnimationFrame(dragRaf.current)
      dragRaf.current = 0
    }
    pendingDrag.current = null
    drag.current = null
    if (slideRef.current) delete slideRef.current.dataset.dragging
    trackRef.current?.style.removeProperty('--ir-drag')
  }

  useEffect(() => {
    if (n < 2) clearDrag()
  }, [n])

  useEffect(() => () => clearDrag(), [])

  if (!n) return null

  function go(next: number, source?: 'prev' | 'next') {
    const target = clamp(next, 0, n - 1)
    if (!loop && n > 1 && ((source === 'prev' && target === 0) || (source === 'next' && target === n - 1))) {
      flushSync(() => set(target))
      if (source === 'prev' && prevRef.current?.disabled) nextRef.current?.focus({ preventScroll: true })
      else if (source === 'next' && nextRef.current?.disabled) prevRef.current?.focus({ preventScroll: true })
    } else {
      set(target)
    }
  }

  function advance(by: number, source?: 'prev' | 'next') {
    if (n < 2) return
    const next = loop ? (at + by + n) % n : clamp(at + by, 0, n - 1)
    go(next, source)
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (n < 2 || e.button !== 0 || !e.isPrimary) return
    if (
      e.target instanceof Element &&
      e.target.closest('button, a, input, textarea, select, [role="slider"], [contenteditable="true"]')
    ) {
      return
    }
    if (trackRef.current) delete trackRef.current.dataset.enter
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic or already-ended pointers cannot be captured.
    }
    holdSelection(e.currentTarget)
    drag.current = {
      id: e.pointerId,
      startX: e.clientX,
      active: false,
      rtl: e.currentTarget.matches(':dir(rtl)'),
      reduced: reducedMotion(e.currentTarget),
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state || e.pointerId !== state.id || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dx = e.clientX - state.startX
    if (!state.active && Math.abs(dx) > 4) {
      state.active = true
      e.currentTarget.dataset.dragging = 'true'
    }
    if (!state.active || state.reduced) return
    const forward = (dx < 0) !== state.rtl
    const blocked = !loop && ((forward && at === n - 1) || (!forward && at === 0))
    pendingDrag.current = Math.round(blocked ? dx * 0.25 : dx)
    if (!dragRaf.current) {
      dragRaf.current = window.requestAnimationFrame(() => {
        dragRaf.current = 0
        if (pendingDrag.current !== null && drag.current?.active) {
          trackRef.current?.style.setProperty('--ir-drag', `${pendingDrag.current}px`)
        }
      })
    }
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state || e.pointerId !== state.id) return
    const dx = e.clientX - state.startX
    const rtl = state.rtl
    clearDrag()
    if (Math.abs(dx) > 36) advance((dx < 0) !== rtl ? 1 : -1)
  }

  return (
    <section
      aria-label={label}
      aria-roledescription="carousel"
      className="iris ir-carousel"
      onKeyDown={(e) => {
        if (n < 2 || !(e.target instanceof Element) || !e.target.closest('.ir-carousel-nav')) return
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const rtl = e.currentTarget.matches(':dir(rtl)')
        const source =
          e.target === prevRef.current ? 'prev' : e.target === nextRef.current ? 'next' : undefined
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          advance((e.key === 'ArrowRight') !== rtl ? 1 : -1, source)
        } else if (e.key === 'Home') {
          e.preventDefault()
          go(0, source)
        } else if (e.key === 'End') {
          e.preventDefault()
          go(n - 1, source)
        }
      }}
    >
      <div
        ref={slideRef}
        className="ir-slide"
        data-draggable={n > 1 || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={clearDrag}
        onLostPointerCapture={clearDrag}
      >
        <div
          key={at}
          ref={trackRef}
          data-enter={slideState.enter || undefined}
          onAnimationEnd={(e) => {
            if (e.currentTarget === e.target) delete e.currentTarget.dataset.enter
          }}
          role="group"
          aria-roledescription="slide"
          aria-label={`${at + 1} of ${n}: ${items[at].label}`}
        >
          {items[at].content}
        </div>
      </div>
      <div className="ir-row ir-carousel-nav">
        <ActionKey
          ref={prevRef}
          disabled={n < 2 || (!loop && !at)}
          aria-label="Previous slide"
          onClick={() => advance(-1, 'prev')}
        >
          <ChevronLeft size={16} aria-hidden />
        </ActionKey>
        <span className="ir-carousel-caption" aria-live="polite" aria-atomic="true">
          <span className="ir-cut">{items[at].label}</span>
          <span className="ir-value">
            {at + 1}/{n}
          </span>
        </span>
        <ActionKey
          ref={nextRef}
          disabled={n < 2 || (!loop && at === n - 1)}
          aria-label="Next slide"
          onClick={() => advance(1, 'next')}
        >
          <ChevronRight size={16} aria-hidden />
        </ActionKey>
      </div>
    </section>
  )
}
