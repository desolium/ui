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
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import Check from 'lucide-react/icons/check'
import ChevronRight from 'lucide-react/icons/chevron-right'
import ChevronsDownUp from 'lucide-react/icons/chevrons-down-up'
import ChevronsUpDown from 'lucide-react/icons/chevrons-up-down'
import Copy from 'lucide-react/icons/copy'
import Link2 from 'lucide-react/icons/link-2'
import Search from 'lucide-react/icons/search'
import X from 'lucide-react/icons/x'
import { fromPointer, pressFeedback } from './press'
import { ActionKey } from './shared'

export type JsonValue = unknown

export interface JsonCopyPayload {
  kind: 'path' | 'value'
  path: string
  text: string
}

export interface JsonViewerProps {
  data: JsonValue
  label?: string
  defaultExpandDepth?: number
  searchable?: boolean
  rootName?: string
  maxHeight?: number | string
  onCopy?: (payload: JsonCopyPayload) => void
}

type NodeKind =
  | 'object'
  | 'array'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'undefined'
  | 'circular'
  | 'other'

interface TreeEntry {
  id: string
  path: string
  keyLabel?: string
  kind: NodeKind
  depth: number
  raw: unknown
  display: string
  searchValue: string
  searchKeyLower: string
  searchValLower: string
  children: TreeEntry[]
}

interface VisibleRow {
  node: TreeEntry
  parentId?: string
  pos: number
  size: number
  isDirectMatch: boolean
}

const MAX_DEPTH = 64
const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const VIRTUAL_THRESHOLD = 120
const ROW_HEIGHT = 28
const OVERSCAN = 14
const EMPTY_OVERRIDES: ReadonlyMap<string, boolean> = new Map()
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

function safeToString(value: unknown): string {
  try {
    return String(value)
  } catch {
    return '[Object]'
  }
}

function joinPath(parent: string, key: string | number) {
  if (typeof key === 'number') return `${parent}[${key}]`
  if (IDENTIFIER_RE.test(key)) return `${parent}.${key}`
  return `${parent}[${JSON.stringify(key)}]`
}

function toSerializable(value: unknown, ancestors: WeakSet<object>, depth: number): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
  if (value === undefined) return 'undefined'
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value)
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'symbol') return String(value)
  if (typeof value === 'function') return `[Function${value.name ? `: ${value.name}` : ''}]`
  if (typeof value !== 'object') return safeToString(value)

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString()
  }
  if (value instanceof RegExp) return String(value)
  if (ancestors.has(value)) return '[Circular]'
  if (depth >= MAX_DEPTH) return '[Max depth]'

  ancestors.add(value)
  try {
    if (Array.isArray(value)) {
      const arr = new Array<unknown>(value.length)
      for (let i = 0; i < value.length; i++) {
        arr[i] = toSerializable(value[i], ancestors, depth + 1)
      }
      return arr
    }
    if (value instanceof Set) {
      const arr: unknown[] = []
      for (const item of value.values()) {
        arr.push(toSerializable(item, ancestors, depth + 1))
      }
      return arr
    }
    if (value instanceof Map) {
      const obj: Record<string, unknown> = {}
      for (const [k, v] of value.entries()) {
        obj[safeToString(k)] = toSerializable(v, ancestors, depth + 1)
      }
      return obj
    }
    const obj: Record<string, unknown> = {}
    const keys = Object.keys(value as Record<string, unknown>)
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]
      let val: unknown
      try {
        val = (value as Record<string, unknown>)[k]
      } catch {
        val = '[Unreadable]'
      }
      if (val !== undefined) {
        obj[k] = toSerializable(val, ancestors, depth + 1)
      }
    }
    return obj
  } finally {
    ancestors.delete(value)
  }
}

function safeStringify(value: unknown): string {
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : JSON.stringify(String(value))
  if (typeof value === 'boolean') return String(value)
  if (value === null) return 'null'
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'symbol') return String(value)
  if (typeof value === 'function') return `[Function${value.name ? `: ${value.name}` : ''}]`

  try {
    return JSON.stringify(toSerializable(value, new WeakSet<object>(), 0), null, 2)
  } catch {
    return safeToString(value)
  }
}

function makeEntry(
  path: string,
  kind: NodeKind,
  depth: number,
  raw: unknown,
  display: string,
  searchValue: string,
  children: TreeEntry[],
  keyLabel?: string
): TreeEntry {
  return {
    id: path,
    path,
    keyLabel,
    kind,
    depth,
    raw,
    display,
    searchValue,
    searchKeyLower: keyLabel ? keyLabel.toLowerCase() : '',
    searchValLower: searchValue ? searchValue.toLowerCase() : '',
    children,
  }
}

function buildNode(
  raw: unknown,
  path: string,
  depth: number,
  ancestors: Map<object, string>,
  keyLabel?: string
): TreeEntry {
  if (raw === null) {
    return makeEntry(path, 'null', depth, raw, 'null', 'null', [], keyLabel)
  }

  if (raw === undefined) {
    return makeEntry(path, 'undefined', depth, raw, 'undefined', 'undefined', [], keyLabel)
  }

  const t = typeof raw
  if (t === 'string') {
    const str = raw as string
    return makeEntry(path, 'string', depth, raw, JSON.stringify(str), str, [], keyLabel)
  }
  if (t === 'number') {
    const num = String(raw)
    return makeEntry(path, 'number', depth, raw, num, num, [], keyLabel)
  }
  if (t === 'boolean') {
    const bool = String(raw)
    return makeEntry(path, 'boolean', depth, raw, bool, bool, [], keyLabel)
  }
  if (t === 'bigint') {
    const text = `${raw}n`
    return makeEntry(path, 'number', depth, raw, text, text, [], keyLabel)
  }
  if (t !== 'object') {
    const text =
      t === 'function'
        ? `[Function${(raw as { name?: string }).name ? `: ${(raw as { name?: string }).name}` : ''}]`
        : safeToString(raw)
    return makeEntry(path, 'other', depth, raw, text, text, [], keyLabel)
  }

  const obj = raw as object
  if (obj instanceof Date) {
    const iso = Number.isNaN(obj.getTime()) ? 'Invalid Date' : obj.toISOString()
    return makeEntry(path, 'string', depth, raw, JSON.stringify(iso), iso, [], keyLabel)
  }
  if (obj instanceof RegExp) {
    const text = String(obj)
    return makeEntry(path, 'other', depth, raw, text, text, [], keyLabel)
  }

  const existingPath = ancestors.get(obj)
  if (existingPath !== undefined) {
    const text = `[Circular -> ${existingPath}]`
    return makeEntry(path, 'circular', depth, raw, text, text, [], keyLabel)
  }

  if (depth >= MAX_DEPTH) {
    return makeEntry(path, 'other', depth, raw, '[Max depth]', 'max depth', [], keyLabel)
  }

  ancestors.set(obj, path)
  const children: TreeEntry[] = []

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      children.push(buildNode(obj[i], joinPath(path, i), depth + 1, ancestors, String(i)))
    }
    ancestors.delete(obj)
    const display =
      children.length === 0 ? '[]' : `[ ${children.length} ${children.length === 1 ? 'item' : 'items'} ]`
    return makeEntry(path, 'array', depth, raw, display, '', children, keyLabel)
  }

  if (obj instanceof Set) {
    let i = 0
    for (const val of obj.values()) {
      children.push(buildNode(val, joinPath(path, i), depth + 1, ancestors, String(i)))
      i++
    }
    ancestors.delete(obj)
    const display =
      children.length === 0 ? '[]' : `[ ${children.length} ${children.length === 1 ? 'item' : 'items'} ]`
    return makeEntry(path, 'array', depth, raw, display, '', children, keyLabel)
  }

  if (obj instanceof Map) {
    const seenKeys = new Map<string, number>()
    for (const [rawKey, v] of obj.entries()) {
      const k = safeToString(rawKey)
      const count = seenKeys.get(k) ?? 0
      seenKeys.set(k, count + 1)
      const childPath = count === 0 ? joinPath(path, k) : `${joinPath(path, k)}#${count}`
      children.push(buildNode(v, childPath, depth + 1, ancestors, k))
    }
  } else {
    const record = obj as Record<string, unknown>
    const keys = Object.keys(record)
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]
      let v: unknown
      try {
        v = record[k]
      } catch {
        v = '[Unreadable]'
      }
      children.push(buildNode(v, joinPath(path, k), depth + 1, ancestors, k))
    }
  }
  ancestors.delete(obj)

  const display =
    children.length === 0 ? '{}' : `{ ${children.length} ${children.length === 1 ? 'key' : 'keys'} }`
  return makeEntry(path, 'object', depth, raw, display, '', children, keyLabel)
}

function buildRoots(data: unknown, rootName?: string): TreeEntry[] {
  const ancestors = new Map<object, string>()
  if (rootName !== undefined) {
    return [buildNode(data, '$', 1, ancestors, rootName)]
  }
  if (
    typeof data === 'object' &&
    data !== null &&
    !(data instanceof Date) &&
    !(data instanceof RegExp)
  ) {
    const rootNode = buildNode(data, '$', 0, ancestors)
    if (rootNode.children.length > 0) {
      return rootNode.children
    }
    return [{ ...rootNode, depth: 1 }]
  }
  return [buildNode(data, '$', 1, ancestors)]
}

function collectBranchIds(nodes: readonly TreeEntry[], maxDepth = Infinity) {
  const ids = new Set<string>()
  function visit(list: readonly TreeEntry[]) {
    for (const node of list) {
      if (node.children.length > 0) {
        if (node.depth <= maxDepth) ids.add(node.id)
        visit(node.children)
      }
    }
  }
  visit(nodes)
  return ids
}

function renderMarked(text: string, needleLower: string): ReactNode {
  if (!needleLower) return text
  const lower = text.toLowerCase()
  const len = needleLower.length
  const parts: ReactNode[] = []
  let start = 0
  let index = lower.indexOf(needleLower, start)
  let key = 0

  while (index !== -1) {
    if (index > start) parts.push(text.slice(start, index))
    parts.push(
      <mark key={key++} className="ir-json-viewer-mark">
        {text.slice(index, index + len)}
      </mark>
    )
    start = index + len
    index = lower.indexOf(needleLower, start)
  }

  if (start === 0) return text
  if (start < text.length) parts.push(text.slice(start))
  return parts
}

interface JsonViewerRowProps {
  row: VisibleRow
  index: number
  open: boolean
  isActive: boolean
  isTabTarget: boolean
  copiedKind: 'path' | 'value' | null
  copiedSeq: number
  highlightLower: string
  registerCell: (id: string, el: HTMLDivElement | null) => void
  onCellFocus: (id: string) => void
  onCellClick: (id: string, branch: boolean, el: HTMLDivElement) => void
  onCellKeyDown: (event: KeyboardEvent<HTMLDivElement>, index: number, row: VisibleRow) => void
  onCopy: (node: TreeEntry, kind: 'path' | 'value') => void
  onActionKeyDown: (event: KeyboardEvent<HTMLButtonElement>, index: number) => void
}

const JsonViewerRow = memo(function JsonViewerRow({
  row,
  index,
  open,
  isActive,
  isTabTarget,
  copiedKind,
  copiedSeq,
  highlightLower,
  registerCell,
  onCellFocus,
  onCellClick,
  onCellKeyDown,
  onCopy,
  onActionKeyDown,
}: JsonViewerRowProps) {
  const { node } = row
  const branch = node.children.length > 0
  const copiedPath = copiedKind === 'path'
  const copiedVal = copiedKind === 'value'

  return (
    <div
      role="row"
      aria-rowindex={index + 1}
      aria-level={node.depth}
      aria-posinset={row.pos}
      aria-setsize={row.size}
      aria-expanded={branch ? open : undefined}
      aria-selected={isActive}
      className="ir-json-viewer-row"
      data-active={isActive || undefined}
      data-match={row.isDirectMatch || undefined}
    >
      <div
        ref={(el) => registerCell(node.id, el)}
        role="gridcell"
        className="ir-json-viewer-cell"
        tabIndex={isTabTarget ? 0 : -1}
        style={{ '--ir-jv-depth': Math.max(0, node.depth - 1) } as CSSProperties}
        onFocus={() => onCellFocus(node.id)}
        onPointerDown={(event) => {
          if (event.button === 0 && event.isPrimary) fromPointer(event.currentTarget)
        }}
        onClick={(event) => {
          const selection = typeof window !== 'undefined' ? window.getSelection() : null
          if (selection && !selection.isCollapsed) return
          onCellClick(node.id, branch, event.currentTarget)
        }}
        onKeyDown={(event) => onCellKeyDown(event, index, row)}
      >
        {branch ? (
          <span
            className="ir-json-viewer-caret"
            data-open={open || undefined}
            aria-hidden="true"
          >
            <ChevronRight size={12} />
          </span>
        ) : (
          <span className="ir-json-viewer-spacer" aria-hidden="true" />
        )}

        <span className="ir-json-viewer-entry">
          {node.keyLabel !== undefined && (
            <>
              <span className="ir-json-viewer-key">
                {renderMarked(node.keyLabel, highlightLower)}
              </span>
              <span className="ir-json-viewer-punct">:</span>
            </>
          )}

          {branch ? (
            open ? (
              <span className="ir-json-viewer-branch-open">
                <span className="ir-json-viewer-punct">
                  {node.kind === 'array' ? '[' : '{'}
                </span>
                <span className="ir-json-viewer-hint">
                  {node.children.length}{' '}
                  {node.kind === 'array'
                    ? node.children.length === 1
                      ? 'item'
                      : 'items'
                    : node.children.length === 1
                      ? 'key'
                      : 'keys'}
                </span>
              </span>
            ) : (
              <span className="ir-json-viewer-summary">{node.display}</span>
            )
          ) : (
            <span className="ir-json-viewer-val" data-kind={node.kind}>
              {renderMarked(node.display, highlightLower)}
            </span>
          )}
        </span>
      </div>

      <div role="gridcell" className="ir-json-viewer-actions">
        <button
          type="button"
          {...pressFeedback}
          className="ir-json-viewer-act"
          tabIndex={isTabTarget ? 0 : -1}
          aria-label={`Copy path ${node.path}`}
          title={`Copy path (${node.path})`}
          onClick={() => onCopy(node, 'path')}
          onKeyDown={(event) => onActionKeyDown(event, index)}
        >
          <span className="ir-contact">
            {copiedPath ? (
              <Check key={`p-${copiedSeq}`} className="ir-change" size={12} aria-hidden="true" />
            ) : (
              <Link2 size={12} aria-hidden="true" />
            )}
          </span>
        </button>
        <button
          type="button"
          {...pressFeedback}
          className="ir-json-viewer-act"
          tabIndex={isTabTarget ? 0 : -1}
          aria-label={`Copy value at ${node.path}`}
          title="Copy value"
          onClick={() => onCopy(node, 'value')}
          onKeyDown={(event) => onActionKeyDown(event, index)}
        >
          <span className="ir-contact">
            {copiedVal ? (
              <Check key={`v-${copiedSeq}`} className="ir-change" size={12} aria-hidden="true" />
            ) : (
              <Copy size={12} aria-hidden="true" />
            )}
          </span>
        </button>
      </div>
    </div>
  )
})

export function JsonViewer({
  data,
  label,
  defaultExpandDepth = 2,
  searchable = true,
  rootName,
  maxHeight,
  onCopy,
}: JsonViewerProps) {
  const titleId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  const cellRefs = useRef(new Map<string, HTMLDivElement>())
  const pendingFocusIdRef = useRef<string | null>(null)
  const scrollRafRef = useRef(0)
  const announceRafRef = useRef(0)
  const onCopyRef = useRef(onCopy)
  const copySeq = useRef(0)

  const safeDepth = Number.isFinite(defaultExpandDepth)
    ? Math.max(0, Math.floor(defaultExpandDepth))
    : defaultExpandDepth === Infinity
      ? Infinity
      : 2

  const roots = useMemo(() => buildRoots(data, rootName), [data, rootName])
  const allBranchIds = useMemo(() => collectBranchIds(roots, Infinity), [roots])

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() =>
    collectBranchIds(roots, safeDepth)
  )
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const trimmedQuery = deferredQuery.trim()
  const queryLower = trimmedQuery.toLowerCase()
  const [searchOverrideState, setSearchOverrideState] = useState<{
    query: string
    map: ReadonlyMap<string, boolean>
  }>(() => ({ query: '', map: EMPTY_OVERRIDES }))
  const activeOverrides =
    searchOverrideState.query === trimmedQuery ? searchOverrideState.map : EMPTY_OVERRIDES
  const [focusId, setFocusId] = useState<string>(() => roots[0]?.id ?? '')
  const [copied, setCopied] = useState<{ id: string; kind: 'path' | 'value'; seq: number } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(320)

  useEffect(() => {
    onCopyRef.current = onCopy
  }, [onCopy])

  useEffect(() => {
    return () => {
      if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current)
      if (announceRafRef.current) window.cancelAnimationFrame(announceRafRef.current)
    }
  }, [])

  // Keep expansion state synced cleanly if root data reference changes.
  const prevDataRef = useRef({ data, rootName, safeDepth })
  useEffect(() => {
    const prev = prevDataRef.current
    if (
      !Object.is(prev.data, data) ||
      prev.rootName !== rootName ||
      prev.safeDepth !== safeDepth
    ) {
      prevDataRef.current = { data, rootName, safeDepth }
      setExpanded(collectBranchIds(roots, safeDepth))
      setScrollTop(0)
      if (bodyRef.current) bodyRef.current.scrollTop = 0
    }
  }, [data, rootName, safeDepth, roots])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])

  function announce(message: string) {
    setAnnouncement('')
    if (typeof window === 'undefined') return
    if (announceRafRef.current) window.cancelAnimationFrame(announceRafRef.current)
    announceRafRef.current = window.requestAnimationFrame(() => {
      announceRafRef.current = 0
      setAnnouncement(message)
    })
  }

  const searchAnalysis = useMemo(() => {
    if (!queryLower) return null
    const directMatches = new Set<string>()
    const visibleIds = new Set<string>()
    const autoExpand = new Set<string>()

    function walk(node: TreeEntry, includeSubtree: boolean): boolean {
      const keyHit = Boolean(node.searchKeyLower && node.searchKeyLower.includes(queryLower))
      const valHit = Boolean(node.searchValLower && node.searchValLower.includes(queryLower))
      const selfMatch = keyHit || valHit
      if (selfMatch) directMatches.add(node.id)

      let childMatch = false
      for (let i = 0; i < node.children.length; i++) {
        if (walk(node.children[i], includeSubtree || selfMatch)) {
          childMatch = true
        }
      }

      if (selfMatch || childMatch || includeSubtree) {
        visibleIds.add(node.id)
        if (childMatch) autoExpand.add(node.id)
        return true
      }
      return false
    }

    for (let i = 0; i < roots.length; i++) walk(roots[i], false)
    return { directMatches, visibleIds, autoExpand }
  }, [roots, queryLower])

  function isBranchExpanded(id: string) {
    if (searchAnalysis) {
      const override = activeOverrides.get(id)
      if (override !== undefined) return override
      return searchAnalysis.autoExpand.has(id) || expanded.has(id)
    }
    return expanded.has(id)
  }

  const visibleRows = useMemo(() => {
    const list: VisibleRow[] = []
    const isOpen = (id: string) => {
      if (searchAnalysis) {
        const override = activeOverrides.get(id)
        if (override !== undefined) return override
        return searchAnalysis.autoExpand.has(id) || expanded.has(id)
      }
      return expanded.has(id)
    }
    function visit(nodes: readonly TreeEntry[], parentId?: string) {
      const filtered = searchAnalysis
        ? nodes.filter((node) => searchAnalysis.visibleIds.has(node.id))
        : nodes
      for (let idx = 0; idx < filtered.length; idx++) {
        const node = filtered[idx]
        list.push({
          node,
          parentId,
          pos: idx + 1,
          size: filtered.length,
          isDirectMatch: Boolean(searchAnalysis?.directMatches.has(node.id)),
        })
        if (node.children.length > 0 && isOpen(node.id)) {
          visit(node.children, node.id)
        }
      }
    }
    visit(roots)
    return list
  }, [roots, expanded, searchAnalysis, activeOverrides])

  const resolvedMaxHeight =
    typeof maxHeight === 'number'
      ? Number.isFinite(maxHeight) && maxHeight > 0
        ? `${maxHeight}px`
        : undefined
      : maxHeight

  const shouldVirtualize = Boolean(resolvedMaxHeight) && visibleRows.length > VIRTUAL_THRESHOLD
  const isLargeUnbounded = !resolvedMaxHeight && visibleRows.length > VIRTUAL_THRESHOLD

  useEffect(() => {
    if (!shouldVirtualize) return
    const body = bodyRef.current
    if (!body) return
    const measure = () => {
      const h = body.clientHeight
      if (h > 0) setViewportHeight((prev) => (prev === h ? prev : h))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(body)
    return () => observer.disconnect()
  }, [shouldVirtualize])

  useIsomorphicLayoutEffect(() => {
    const pendingId = pendingFocusIdRef.current
    if (!pendingId) return
    const el = cellRefs.current.get(pendingId)
    if (el) {
      pendingFocusIdRef.current = null
      el.focus()
    }
  })

  const tabIndexRow = Math.max(
    0,
    visibleRows.findIndex((row) => row.node.id === focusId)
  )

  const { startIndex, endIndex, topPad, bottomPad } = useMemo(() => {
    if (!shouldVirtualize) {
      return { startIndex: 0, endIndex: visibleRows.length, topPad: 0, bottomPad: 0 }
    }
    const maxScroll = Math.max(0, visibleRows.length * ROW_HEIGHT - viewportHeight)
    const clampedScroll = Math.min(scrollTop, maxScroll)
    const rawStart = Math.floor(clampedScroll / ROW_HEIGHT)
    const visibleCount = Math.max(1, Math.ceil(viewportHeight / ROW_HEIGHT))
    const start = Math.max(0, rawStart - OVERSCAN)
    const end = Math.min(visibleRows.length, rawStart + visibleCount + OVERSCAN)
    return {
      startIndex: start,
      endIndex: end,
      topPad: start * ROW_HEIGHT,
      bottomPad: (visibleRows.length - end) * ROW_HEIGHT,
    }
  }, [shouldVirtualize, visibleRows.length, viewportHeight, scrollTop])

  const effectiveTabIndexRow =
    tabIndexRow >= startIndex && tabIndexRow < endIndex ? tabIndexRow : startIndex

  const hasBranches = allBranchIds.size > 0
  const { allExpanded, allCollapsed } = useMemo(() => {
    if (!hasBranches) return { allExpanded: false, allCollapsed: true }
    let count = 0
    for (const id of allBranchIds) {
      const open = searchAnalysis
        ? (activeOverrides.get(id) ?? (searchAnalysis.autoExpand.has(id) || expanded.has(id)))
        : expanded.has(id)
      if (open) count++
    }
    return {
      allExpanded: count === allBranchIds.size,
      allCollapsed: count === 0,
    }
  }, [hasBranches, allBranchIds, expanded, searchAnalysis, activeOverrides])

  function setNodeExpanded(id: string, open: boolean) {
    if (searchAnalysis) {
      setSearchOverrideState((prev) => {
        const base = prev.query === trimmedQuery ? prev.map : EMPTY_OVERRIDES
        const next = new Map(base)
        next.set(id, open)
        return { query: trimmedQuery, map: next }
      })
      return
    }
    setExpanded((prev) => {
      if (open === prev.has(id)) return prev
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function toggleNode(id: string) {
    setNodeExpanded(id, !isBranchExpanded(id))
  }

  function expandAll() {
    if (searchAnalysis) {
      const map = new Map<string, boolean>()
      for (const id of allBranchIds) map.set(id, true)
      setSearchOverrideState({ query: trimmedQuery, map })
    } else {
      setExpanded(new Set(allBranchIds))
    }
    announce('Expanded all sections')
  }

  function collapseAll() {
    if (searchAnalysis) {
      const map = new Map<string, boolean>()
      for (const id of allBranchIds) map.set(id, false)
      setSearchOverrideState({ query: trimmedQuery, map })
    } else {
      setExpanded(new Set())
    }
    announce('Collapsed all sections')
  }

  function focusRow(index: number) {
    if (index < 0 || index >= visibleRows.length) return
    const target = visibleRows[index]
    setFocusId(target.node.id)
    const existing = cellRefs.current.get(target.node.id)
    if (existing) {
      existing.focus()
      return
    }
    pendingFocusIdRef.current = target.node.id
    const body = bodyRef.current
    if (body) {
      const rowTop = index * ROW_HEIGHT
      const rowBottom = rowTop + ROW_HEIGHT
      const viewTop = body.scrollTop
      const viewBottom = viewTop + body.clientHeight
      let nextScroll = viewTop
      if (rowTop < viewTop) {
        nextScroll = rowTop
      } else if (rowBottom > viewBottom) {
        nextScroll = Math.max(0, rowBottom - body.clientHeight)
      }
      body.scrollTop = nextScroll
      setScrollTop(nextScroll)
    }
  }

  function expandSiblings(parentId?: string) {
    const ids: string[] = []
    for (let i = 0; i < visibleRows.length; i++) {
      const row = visibleRows[i]
      if (row.parentId === parentId && row.node.children.length > 0) {
        ids.push(row.node.id)
      }
    }
    if (!ids.length) return
    if (searchAnalysis) {
      setSearchOverrideState((prev) => {
        const base = prev.query === trimmedQuery ? prev.map : EMPTY_OVERRIDES
        const next = new Map(base)
        for (let i = 0; i < ids.length; i++) next.set(ids[i], true)
        return { query: trimmedQuery, map: next }
      })
      return
    }
    setExpanded((prev) => {
      const next = new Set(prev)
      for (let i = 0; i < ids.length; i++) next.add(ids[i])
      return next
    })
  }

  async function copyItem(node: TreeEntry, kind: 'path' | 'value') {
    const text = kind === 'path' ? node.path : safeStringify(node.raw)
    const seq = ++copySeq.current
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(text)
    } catch {
      if (seq !== copySeq.current) return
      announce('Clipboard unavailable')
      return
    }
    if (seq !== copySeq.current) return
    setCopied({ id: node.id, kind, seq })
    announce(kind === 'path' ? `Copied path ${node.path}` : `Copied value at ${node.path}`)
    onCopyRef.current?.({ kind, path: node.path, text })
  }

  function handleCellKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number, row: VisibleRow) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const rtl = Boolean(treeRef.current?.matches(':dir(rtl)'))
    const openKey = rtl ? 'ArrowLeft' : 'ArrowRight'
    const closeKey = rtl ? 'ArrowRight' : 'ArrowLeft'
    const branch = row.node.children.length > 0
    const open = branch && isBranchExpanded(row.node.id)

    if (event.key === 'ArrowDown') {
      focusRow(index + 1)
    } else if (event.key === 'ArrowUp') {
      focusRow(index - 1)
    } else if (event.key === 'Home') {
      focusRow(0)
    } else if (event.key === 'End') {
      focusRow(visibleRows.length - 1)
    } else if (event.key === openKey) {
      if (branch) {
        if (open) focusRow(index + 1)
        else setNodeExpanded(row.node.id, true)
      }
    } else if (event.key === closeKey) {
      if (branch && open) {
        setNodeExpanded(row.node.id, false)
      } else if (row.parentId) {
        const parentIdx = visibleRows.findIndex((entry) => entry.node.id === row.parentId)
        if (parentIdx >= 0) focusRow(parentIdx)
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (branch) toggleNode(row.node.id)
    } else if (event.key === '*') {
      expandSiblings(row.parentId)
    } else {
      return
    }
    event.preventDefault()
  }

  function handleActionKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'Escape') {
      event.preventDefault()
      focusRow(index)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusRow(index + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusRow(index - 1)
    }
  }

  const handlersRef = useRef({
    onCellClick: (id: string, branch: boolean, el: HTMLDivElement) => {
      fromPointer(el)
      setFocusId(id)
      el.focus({ preventScroll: true })
      if (branch) toggleNode(id)
    },
    onCellKeyDown: handleCellKeyDown,
    onCopy: copyItem,
    onActionKeyDown: handleActionKeyDown,
  })
  handlersRef.current = {
    onCellClick: (id: string, branch: boolean, el: HTMLDivElement) => {
      fromPointer(el)
      setFocusId(id)
      el.focus({ preventScroll: true })
      if (branch) toggleNode(id)
    },
    onCellKeyDown: handleCellKeyDown,
    onCopy: copyItem,
    onActionKeyDown: handleActionKeyDown,
  }

  const registerCell = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) cellRefs.current.set(id, el)
    else cellRefs.current.delete(id)
  }, [])
  const stableCellFocus = useCallback((id: string) => setFocusId(id), [])
  const stableCellClick = useCallback(
    (id: string, branch: boolean, el: HTMLDivElement) => handlersRef.current.onCellClick(id, branch, el),
    []
  )
  const stableCellKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, index: number, row: VisibleRow) =>
      handlersRef.current.onCellKeyDown(event, index, row),
    []
  )
  const stableCopy = useCallback(
    (node: TreeEntry, kind: 'path' | 'value') => void handlersRef.current.onCopy(node, kind),
    []
  )
  const stableActionKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) =>
      handlersRef.current.onActionKeyDown(event, index),
    []
  )

  function handleBodyScroll() {
    if (!shouldVirtualize || scrollRafRef.current) return
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = 0
      const top = bodyRef.current?.scrollTop ?? 0
      setScrollTop((prev) => (prev === top ? prev : top))
    })
  }

  const bodyStyle = resolvedMaxHeight ? { maxHeight: resolvedMaxHeight } : undefined
  const rowGroupStyle =
    shouldVirtualize && (topPad > 0 || bottomPad > 0)
      ? { paddingTop: topPad, paddingBottom: bottomPad }
      : undefined
  const renderedRows = shouldVirtualize ? visibleRows.slice(startIndex, endIndex) : visibleRows

  const matchCount = searchAnalysis ? searchAnalysis.directMatches.size : null
  const regionName = label ?? 'JSON inspector'
  const showHead = Boolean(label || searchable || hasBranches)

  return (
    <div
      className="iris ir-json-viewer"
      data-headless={!showHead || undefined}
      role="region"
      aria-labelledby={label ? titleId : undefined}
      aria-label={label ? undefined : regionName}
    >
      {showHead && (
      <div className="ir-json-viewer-head">
        {label && (
          <span id={titleId} className="ir-json-viewer-title ir-cut">
            {label}
          </span>
        )}
        <div className="ir-json-viewer-controls">
          {searchable && (
            <div
              className="ir-json-viewer-search"
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('button')) return
                searchRef.current?.focus()
              }}
            >
              <Search size={13} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                placeholder="Filter keys or values…"
                aria-label={`Filter ${regionName}`}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && query.length > 0) {
                    event.preventDefault()
                    event.stopPropagation()
                    setQuery('')
                  }
                }}
              />
              {matchCount !== null && (
                <span className="ir-json-viewer-count" aria-hidden="true">
                  {matchCount}
                </span>
              )}
              {query.length > 0 && (
                <button
                  type="button"
                  {...pressFeedback}
                  className="ir-json-viewer-clear"
                  aria-label="Clear filter"
                  onClick={() => {
                    setQuery('')
                    searchRef.current?.focus()
                  }}
                >
                  <span>
                    <X size={12} aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>
          )}

          {hasBranches && (
            <div className="ir-json-viewer-tools" role="group" aria-label="Tree controls">
              <ActionKey
                className="ir-json-viewer-tool"
                aria-label="Expand all"
                title="Expand all"
                disabled={allExpanded}
                onClick={expandAll}
              >
                <ChevronsUpDown size={14} aria-hidden="true" />
              </ActionKey>
              <ActionKey
                className="ir-json-viewer-tool"
                aria-label="Collapse all"
                title="Collapse all"
                disabled={allCollapsed}
                onClick={collapseAll}
              >
                <ChevronsDownUp size={14} aria-hidden="true" />
              </ActionKey>
            </div>
          )}
        </div>
      </div>
      )}

      <div
        ref={bodyRef}
        className="ir-json-viewer-body"
        style={bodyStyle}
        onScroll={shouldVirtualize ? handleBodyScroll : undefined}
      >
        {visibleRows.length > 0 ? (
          <div
            ref={treeRef}
            className="ir-json-viewer-tree"
            data-large={isLargeUnbounded || undefined}
            role="treegrid"
            aria-label={regionName}
            aria-rowcount={visibleRows.length}
          >
            <div role="rowgroup" style={rowGroupStyle}>
              {renderedRows.map((row, offset) => {
                const index = startIndex + offset
                const { node } = row
                const branch = node.children.length > 0
                const open = branch && isBranchExpanded(node.id)
                const isActive = index === tabIndexRow
                const isTabTarget = index === effectiveTabIndexRow
                const isCopied = copied?.id === node.id

                return (
                  <JsonViewerRow
                    key={node.id}
                    row={row}
                    index={index}
                    open={open}
                    isActive={isActive}
                    isTabTarget={isTabTarget}
                    copiedKind={isCopied ? copied!.kind : null}
                    copiedSeq={isCopied ? copied!.seq : 0}
                    highlightLower={row.isDirectMatch ? queryLower : ''}
                    registerCell={registerCell}
                    onCellFocus={stableCellFocus}
                    onCellClick={stableCellClick}
                    onCellKeyDown={stableCellKeyDown}
                    onCopy={stableCopy}
                    onActionKeyDown={stableActionKeyDown}
                  />
                )
              })}
            </div>
          </div>
        ) : (
          <div className="ir-json-viewer-empty">
            <span>No matching keys or values</span>
            {query.length > 0 && (
              <button
                type="button"
                {...pressFeedback}
                className="ir-json-viewer-reset"
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
              >
                <span className="ir-contact">Clear filter</span>
              </button>
            )}
          </div>
        )}
      </div>

      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
    </div>
  )
}
