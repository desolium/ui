import {
  useDeferredValue,
  useEffect,
  useId,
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
import { pressFeedback } from './press'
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

function joinPath(parent: string, key: string | number) {
  if (typeof key === 'number') return `${parent}[${key}]`
  if (IDENTIFIER_RE.test(key)) return `${parent}.${key}`
  return `${parent}[${JSON.stringify(key)}]`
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

  const seen = new WeakSet<object>()
  try {
    return JSON.stringify(
      value,
      (_key, val: unknown) => {
        if (typeof val === 'bigint') return `${val}n`
        if (typeof val === 'symbol') return String(val)
        if (typeof val === 'function') return `[Function${val.name ? `: ${val.name}` : ''}]`
        if (val instanceof Map) return Object.fromEntries(val.entries())
        if (val instanceof Set) return Array.from(val.values())
        if (val instanceof RegExp) return String(val)
        if (typeof val === 'object' && val !== null) {
          if (seen.has(val)) return '[Circular]'
          seen.add(val)
        }
        return val
      },
      2
    )
  } catch {
    return String(value)
  }
}

function buildNode(
  raw: unknown,
  path: string,
  depth: number,
  ancestors: Map<object, string>,
  keyLabel?: string
): TreeEntry {
  const id = path

  if (raw === null) {
    return {
      id,
      path,
      keyLabel,
      kind: 'null',
      depth,
      raw,
      display: 'null',
      searchValue: 'null',
      children: [],
    }
  }

  if (raw === undefined) {
    return {
      id,
      path,
      keyLabel,
      kind: 'undefined',
      depth,
      raw,
      display: 'undefined',
      searchValue: 'undefined',
      children: [],
    }
  }

  const t = typeof raw
  if (t === 'string') {
    const str = raw as string
    return {
      id,
      path,
      keyLabel,
      kind: 'string',
      depth,
      raw,
      display: JSON.stringify(str),
      searchValue: str,
      children: [],
    }
  }
  if (t === 'number') {
    const num = String(raw)
    return {
      id,
      path,
      keyLabel,
      kind: 'number',
      depth,
      raw,
      display: num,
      searchValue: num,
      children: [],
    }
  }
  if (t === 'boolean') {
    const bool = String(raw)
    return {
      id,
      path,
      keyLabel,
      kind: 'boolean',
      depth,
      raw,
      display: bool,
      searchValue: bool,
      children: [],
    }
  }
  if (t === 'bigint') {
    const text = `${raw}n`
    return {
      id,
      path,
      keyLabel,
      kind: 'number',
      depth,
      raw,
      display: text,
      searchValue: text,
      children: [],
    }
  }
  if (t !== 'object') {
    const text = t === 'function' ? `[Function${(raw as { name?: string }).name ? `: ${(raw as { name?: string }).name}` : ''}]` : String(raw)
    return {
      id,
      path,
      keyLabel,
      kind: 'other',
      depth,
      raw,
      display: text,
      searchValue: text,
      children: [],
    }
  }

  const obj = raw as object
  if (obj instanceof Date) {
    const iso = Number.isNaN(obj.getTime()) ? 'Invalid Date' : obj.toISOString()
    return {
      id,
      path,
      keyLabel,
      kind: 'string',
      depth,
      raw,
      display: JSON.stringify(iso),
      searchValue: iso,
      children: [],
    }
  }
  if (obj instanceof RegExp) {
    const text = String(obj)
    return {
      id,
      path,
      keyLabel,
      kind: 'other',
      depth,
      raw,
      display: text,
      searchValue: text,
      children: [],
    }
  }

  const existingPath = ancestors.get(obj)
  if (existingPath !== undefined) {
    const text = `[Circular -> ${existingPath}]`
    return {
      id,
      path,
      keyLabel,
      kind: 'circular',
      depth,
      raw,
      display: text,
      searchValue: text,
      children: [],
    }
  }

  if (depth >= MAX_DEPTH) {
    return {
      id,
      path,
      keyLabel,
      kind: 'other',
      depth,
      raw,
      display: '[Max depth]',
      searchValue: 'max depth',
      children: [],
    }
  }

  ancestors.set(obj, path)
  const children: TreeEntry[] = []

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      children.push(buildNode(obj[i], joinPath(path, i), depth + 1, ancestors, String(i)))
    }
    ancestors.delete(obj)
    return {
      id,
      path,
      keyLabel,
      kind: 'array',
      depth,
      raw,
      display: children.length === 0 ? '[]' : `[ ${children.length} ${children.length === 1 ? 'item' : 'items'} ]`,
      searchValue: '',
      children,
    }
  }

  if (obj instanceof Set) {
    let i = 0
    for (const val of obj.values()) {
      children.push(buildNode(val, joinPath(path, i), depth + 1, ancestors, String(i)))
      i++
    }
    ancestors.delete(obj)
    return {
      id,
      path,
      keyLabel,
      kind: 'array',
      depth,
      raw,
      display: children.length === 0 ? '[]' : `[ ${children.length} ${children.length === 1 ? 'item' : 'items'} ]`,
      searchValue: '',
      children,
    }
  }

  const entries: [string, unknown][] =
    obj instanceof Map
      ? Array.from(obj.entries()).map(([k, v]) => [String(k), v])
      : Object.entries(obj as Record<string, unknown>)

  const seenKeys = new Map<string, number>()
  for (const [k, v] of entries) {
    const count = seenKeys.get(k) ?? 0
    seenKeys.set(k, count + 1)
    const childPath = count === 0 ? joinPath(path, k) : `${joinPath(path, k)}#${count}`
    children.push(buildNode(v, childPath, depth + 1, ancestors, k))
  }
  ancestors.delete(obj)

  return {
    id,
    path,
    keyLabel,
    kind: 'object',
    depth,
    raw,
    display: children.length === 0 ? '{}' : `{ ${children.length} ${children.length === 1 ? 'key' : 'keys'} }`,
    searchValue: '',
    children,
  }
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
      <mark key={key++} className="ir-json-viewer-mark">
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
  const treeRef = useRef<HTMLDivElement>(null)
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
  const [searchOverrides, setSearchOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const [focusId, setFocusId] = useState<string>(() => roots[0]?.id ?? '')
  const [copied, setCopied] = useState<{ id: string; kind: 'path' | 'value'; seq: number } | null>(null)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    onCopyRef.current = onCopy
  }, [onCopy])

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
    }
  }, [data, rootName, safeDepth, roots])

  useEffect(() => {
    setSearchOverrides(new Map())
  }, [trimmedQuery])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])

  function announce(message: string) {
    setAnnouncement('')
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => setAnnouncement(message))
  }

  const searchAnalysis = useMemo(() => {
    if (!trimmedQuery) return null
    const needle = trimmedQuery.toLowerCase()
    const directMatches = new Set<string>()
    const visibleIds = new Set<string>()
    const autoExpand = new Set<string>()

    function walk(node: TreeEntry, includeSubtree: boolean): boolean {
      const keyHit = Boolean(node.keyLabel && node.keyLabel.toLowerCase().includes(needle))
      const valHit = Boolean(node.searchValue && node.searchValue.toLowerCase().includes(needle))
      const selfMatch = keyHit || valHit
      if (selfMatch) directMatches.add(node.id)

      let childMatch = false
      for (const child of node.children) {
        if (walk(child, includeSubtree || selfMatch)) {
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

    for (const root of roots) walk(root, false)
    return { directMatches, visibleIds, autoExpand }
  }, [roots, trimmedQuery])

  function isBranchExpanded(id: string) {
    if (searchAnalysis) {
      const override = searchOverrides.get(id)
      if (override !== undefined) return override
      return searchAnalysis.autoExpand.has(id) || expanded.has(id)
    }
    return expanded.has(id)
  }

  const visibleRows = useMemo(() => {
    const list: VisibleRow[] = []
    function visit(nodes: readonly TreeEntry[], parentId?: string) {
      const filtered = searchAnalysis
        ? nodes.filter((node) => searchAnalysis.visibleIds.has(node.id))
        : nodes
      filtered.forEach((node, idx) => {
        list.push({
          node,
          parentId,
          pos: idx + 1,
          size: filtered.length,
          isDirectMatch: Boolean(searchAnalysis?.directMatches.has(node.id)),
        })
        if (node.children.length > 0 && isBranchExpanded(node.id)) {
          visit(node.children, node.id)
        }
      })
    }
    visit(roots)
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roots, expanded, searchAnalysis, searchOverrides])

  const tabIndexRow = Math.max(
    0,
    visibleRows.findIndex((row) => row.node.id === focusId)
  )

  const hasBranches = allBranchIds.size > 0
  let expandedBranchCount = 0
  for (const id of allBranchIds) {
    if (isBranchExpanded(id)) expandedBranchCount++
  }
  const allExpanded = hasBranches && expandedBranchCount === allBranchIds.size
  const allCollapsed = !hasBranches || expandedBranchCount === 0

  function setNodeExpanded(id: string, open: boolean) {
    if (searchAnalysis) {
      setSearchOverrides((prev) => {
        const next = new Map(prev)
        next.set(id, open)
        return next
      })
      return
    }
    setExpanded((prev) => {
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
      setSearchOverrides(map)
    } else {
      setExpanded(new Set(allBranchIds))
    }
    announce('Expanded all sections')
  }

  function collapseAll() {
    if (searchAnalysis) {
      const map = new Map<string, boolean>()
      for (const id of allBranchIds) map.set(id, false)
      setSearchOverrides(map)
    } else {
      setExpanded(new Set())
    }
    announce('Collapsed all sections')
  }

  function focusRow(index: number) {
    if (index < 0 || index >= visibleRows.length) return
    const target = visibleRows[index]
    setFocusId(target.node.id)
    const cells = treeRef.current?.querySelectorAll<HTMLElement>('.ir-json-viewer-cell')
    cells?.[index]?.focus()
  }

  function expandSiblings(parentId?: string) {
    const siblings = visibleRows.filter(
      (row) => row.parentId === parentId && row.node.children.length > 0
    )
    if (!siblings.length) return
    for (const sibling of siblings) setNodeExpanded(sibling.node.id, true)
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

  const resolvedMaxHeight =
    typeof maxHeight === 'number'
      ? Number.isFinite(maxHeight) && maxHeight > 0
        ? `${maxHeight}px`
        : undefined
      : maxHeight
  const bodyStyle = resolvedMaxHeight ? { maxHeight: resolvedMaxHeight } : undefined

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

      <div className="ir-json-viewer-body" style={bodyStyle}>
        {visibleRows.length > 0 ? (
          <div
            ref={treeRef}
            className="ir-json-viewer-tree"
            role="treegrid"
            aria-label={regionName}
          >
            <div role="rowgroup">
              {visibleRows.map((row, index) => {
                const { node } = row
                const branch = node.children.length > 0
                const open = branch && isBranchExpanded(node.id)
                const isActive = index === tabIndexRow
                const copiedPath = copied?.id === node.id && copied.kind === 'path'
                const copiedVal = copied?.id === node.id && copied.kind === 'value'

                return (
                  <div
                    key={node.id}
                    role="row"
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
                      role="gridcell"
                      className="ir-json-viewer-cell"
                      tabIndex={isActive ? 0 : -1}
                      style={{ '--ir-jv-depth': Math.max(0, node.depth - 1) } as CSSProperties}
                      onFocus={() => setFocusId(node.id)}
                      onClick={(event) => {
                        const selection =
                          typeof window !== 'undefined' ? window.getSelection() : null
                        if (selection && !selection.isCollapsed) return
                        setFocusId(node.id)
                        event.currentTarget.focus()
                        if (branch) toggleNode(node.id)
                      }}
                      onKeyDown={(event) => handleCellKeyDown(event, index, row)}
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
                              {renderMarked(node.keyLabel, trimmedQuery)}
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
                            {renderMarked(node.display, trimmedQuery)}
                          </span>
                        )}
                      </span>
                    </div>

                    <div role="gridcell" className="ir-json-viewer-actions">
                      <button
                        type="button"
                        {...pressFeedback}
                        className="ir-json-viewer-act"
                        tabIndex={isActive ? 0 : -1}
                        aria-label={`Copy path ${node.path}`}
                        title={`Copy path (${node.path})`}
                        onClick={() => copyItem(node, 'path')}
                        onKeyDown={(event) => handleActionKeyDown(event, index)}
                      >
                        <span className="ir-contact">
                          {copiedPath ? (
                            <Check key={`p-${copied.seq}`} className="ir-change" size={12} aria-hidden="true" />
                          ) : (
                            <Link2 size={12} aria-hidden="true" />
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        {...pressFeedback}
                        className="ir-json-viewer-act"
                        tabIndex={isActive ? 0 : -1}
                        aria-label={`Copy value at ${node.path}`}
                        title="Copy value"
                        onClick={() => copyItem(node, 'value')}
                        onKeyDown={(event) => handleActionKeyDown(event, index)}
                      >
                        <span className="ir-contact">
                          {copiedVal ? (
                            <Check key={`v-${copied.seq}`} className="ir-change" size={12} aria-hidden="true" />
                          ) : (
                            <Copy size={12} aria-hidden="true" />
                          )}
                        </span>
                      </button>
                    </div>
                  </div>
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
