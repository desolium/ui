import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import ChevronRight from 'lucide-react/icons/chevron-right'
import ChevronsDownUp from 'lucide-react/icons/chevrons-down-up'
import File from 'lucide-react/icons/file'
import FileAudio from 'lucide-react/icons/file-audio'
import FileBraces from 'lucide-react/icons/file-braces'
import FileCode from 'lucide-react/icons/file-code'
import FileImage from 'lucide-react/icons/file-image'
import FileText from 'lucide-react/icons/file-text'
import FileVideo from 'lucide-react/icons/file-video'
import Folder from 'lucide-react/icons/folder'
import FolderOpen from 'lucide-react/icons/folder-open'
import Pencil from 'lucide-react/icons/pencil'
import Search from 'lucide-react/icons/search'
import X from 'lucide-react/icons/x'
import { ActionKey, useValue, type Tone, type ValueProps } from './shared'
import { fromPointer, pressFeedback, pulse } from './press'
import { respond } from './respond'

export type FileStatus = 'modified' | 'added' | 'untracked' | 'conflict'

export interface FileTreeNode {
  id: string
  name: string
  kind?: 'file' | 'folder'
  children?: readonly FileTreeNode[]
  status?: FileStatus
  /** Optional tone for the status marker. Monochrome by default. */
  tone?: Tone
  icon?: ReactNode
  disabled?: boolean
}

export interface FileTreeProps extends ValueProps<string> {
  label: string
  items: readonly FileTreeNode[]
  expanded?: readonly string[]
  defaultExpanded?: readonly string[]
  onExpandedChange?: (expanded: string[]) => void
  onOpen?: (node: FileTreeNode) => void
  onRename?: (id: string, nextName: string) => void
  searchable?: boolean
  searchPlaceholder?: string
  empty?: ReactNode
  disabled?: boolean
}

interface FlatRow {
  node: FileTreeNode
  depth: number
  parentId?: string
  pos: number
  size: number
  isFolder: boolean
  isExpanded: boolean
  childCount: number
}

const STATUS_CODE: Record<FileStatus, string> = {
  modified: 'M',
  added: 'A',
  untracked: 'U',
  conflict: '!',
}

const STATUS_TEXT: Record<FileStatus, string> = {
  modified: 'modified',
  added: 'added',
  untracked: 'untracked',
  conflict: 'conflict',
}

const CODE_EXT = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'css', 'scss', 'less', 'html', 'htm',
  'xml', 'rs', 'py', 'go', 'java', 'kt', 'swift', 'c', 'cpp', 'h', 'hpp', 'sh',
  'bash', 'zsh', 'sql', 'vue', 'svelte', 'astro', 'rb', 'php', 'lua', 'zig',
])
const DATA_EXT = new Set(['json', 'jsonc', 'yaml', 'yml', 'toml', 'env', 'ini', 'lock'])
const IMAGE_EXT = new Set(['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'ico', 'bmp'])
const AUDIO_EXT = new Set(['wav', 'mp3', 'flac', 'ogg', 'aac', 'm4a', 'aiff'])
const VIDEO_EXT = new Set(['mp4', 'mov', 'webm', 'mkv', 'avi'])
const TEXT_EXT = new Set(['md', 'mdx', 'txt', 'rst', 'pdf', 'rtf', 'log', 'csv'])

function isFolderNode(node: FileTreeNode) {
  return node.kind === 'folder' || node.children !== undefined
}

function fileIconFor(node: FileTreeNode, isFolder: boolean, isExpanded: boolean) {
  if (node.icon) return node.icon
  if (isFolder) return isExpanded ? <FolderOpen size={15} aria-hidden /> : <Folder size={15} aria-hidden />
  const dot = node.name.lastIndexOf('.')
  const ext = dot > 0 ? node.name.slice(dot + 1).toLowerCase() : ''
  if (CODE_EXT.has(ext)) return <FileCode size={15} aria-hidden />
  if (DATA_EXT.has(ext)) return <FileBraces size={15} aria-hidden />
  if (IMAGE_EXT.has(ext)) return <FileImage size={15} aria-hidden />
  if (AUDIO_EXT.has(ext)) return <FileAudio size={15} aria-hidden />
  if (VIDEO_EXT.has(ext)) return <FileVideo size={15} aria-hidden />
  if (TEXT_EXT.has(ext)) return <FileText size={15} aria-hidden />
  return <File size={15} aria-hidden />
}

function filterTree(
  nodes: readonly FileTreeNode[],
  query: string
): { filtered: FileTreeNode[]; autoExpanded: Set<string> } {
  const autoExpanded = new Set<string>()
  function walk(list: readonly FileTreeNode[]): FileTreeNode[] {
    const out: FileTreeNode[] = []
    for (const node of list) {
      const nameMatches = node.name.toLowerCase().includes(query)
      if (node.children?.length) {
        const matchedChildren = walk(node.children)
        if (nameMatches || matchedChildren.length > 0) {
          if (matchedChildren.length > 0) autoExpanded.add(node.id)
          out.push(
            matchedChildren.length > 0
              ? { ...node, children: matchedChildren }
              : { ...node, children: node.children }
          )
        }
      } else if (nameMatches) {
        out.push(node)
      }
    }
    return out
  }
  return { filtered: walk(nodes), autoExpanded }
}

function countAllNodes(nodes: readonly FileTreeNode[]): number {
  let total = 0
  for (const node of nodes) {
    total += 1
    if (node.children?.length) total += countAllNodes(node.children)
  }
  return total
}

function scrollRowIntoView(container: HTMLElement | null, row: HTMLElement | null) {
  if (!container || !row) return
  const cRect = container.getBoundingClientRect()
  const rRect = row.getBoundingClientRect()
  const pad = 4
  const topEdge = cRect.top + container.clientTop + pad
  const bottomEdge = cRect.top + container.clientTop + container.clientHeight - pad
  if (rRect.top < topEdge) {
    container.scrollTop += rRect.top - topEdge
  } else if (rRect.bottom > bottomEdge) {
    container.scrollTop += rRect.bottom - bottomEdge
  }
}

export function FileTree({
  label,
  items,
  expanded,
  defaultExpanded = [],
  onExpandedChange,
  onOpen,
  onRename,
  searchable = false,
  searchPlaceholder = 'Filter files',
  empty,
  disabled,
  ...props
}: FileTreeProps) {
  const [selected, setSelected] = useValue<string>(props, '')
  const [localExpanded, setLocalExpanded] = useState<string[]>(() => Array.from(new Set(defaultExpanded)))
  const [query, setQuery] = useState('')
  const [collapsedInFilter, setCollapsedInFilter] = useState<Set<string>>(() => new Set())
  const [focusedId, setFocusedId] = useState(selected)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [notice, setNotice] = useState('')

  const treeRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())
  const renameInputRef = useRef<HTMLInputElement>(null)
  const renameDoneRef = useRef(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const typeaheadRef = useRef<{ buffer: string; timer: number }>({ buffer: '', timer: 0 })

  const currentExpanded = expanded ?? localExpanded
  const expandedSet = new Set(currentExpanded)
  const trimmedQuery = searchable ? query.trim().toLowerCase() : ''

  const { filtered: visibleItems, autoExpanded } = trimmedQuery
    ? filterTree(items, trimmedQuery)
    : { filtered: items, autoExpanded: new Set<string>() }

  const activeExpanded = trimmedQuery
    ? new Set(
        [...expandedSet, ...autoExpanded].filter((id) => !collapsedInFilter.has(id))
      )
    : expandedSet

  const rows: FlatRow[] = []
  function flatten(list: readonly FileTreeNode[], depth = 1, parentId?: string) {
    list.forEach((node, index) => {
      const folder = isFolderNode(node)
      const isOpen = folder && activeExpanded.has(node.id)
      const childCount = node.children?.length ?? 0
      rows.push({
        node,
        depth,
        parentId,
        pos: index + 1,
        size: list.length,
        isFolder: folder,
        isExpanded: isOpen,
        childCount,
      })
      if (folder && isOpen && node.children?.length) {
        flatten(node.children, depth + 1, node.id)
      }
    })
  }
  flatten(visibleItems)

  const enabledIndices: number[] = []
  for (let i = 0; i < rows.length; i++) {
    if (!disabled && !rows[i].node.disabled) enabledIndices.push(i)
  }

  const focusedRow = rows.find((r) => r.node.id === focusedId && !r.node.disabled)
  const selectedRow = rows.find((r) => r.node.id === selected && !r.node.disabled)
  const tabId =
    focusedRow?.node.id ??
    selectedRow?.node.id ??
    (enabledIndices.length ? rows[enabledIndices[0]].node.id : '')

  const canCollapseAll = !disabled && !trimmedQuery && currentExpanded.length > 0
  const renameTarget =
    onRename && !disabled
      ? rows.find((r) => r.node.id === selected && !r.node.disabled) ??
        rows.find((r) => r.node.id === focusedId && !r.node.disabled)
      : undefined

  useEffect(() => {
    return () => {
      window.clearTimeout(typeaheadRef.current.timer)
    }
  }, [])

  useEffect(() => {
    if (!renamingId) return
    const input = renameInputRef.current
    if (!input) return
    input.focus()
    const targetRow = rows.find((r) => r.node.id === renamingId)
    const val = input.value
    const dot = targetRow && !targetRow.isFolder ? val.lastIndexOf('.') : -1
    if (dot > 0) {
      input.setSelectionRange(0, dot)
    } else {
      input.select()
    }
    // Only run when entering rename mode for a node.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renamingId])

  function commitExpanded(next: Set<string>) {
    const list = Array.from(next)
    if (expanded === undefined) setLocalExpanded(list)
    onExpandedChange?.(list)
  }

  function setFolderOpen(id: string, open: boolean) {
    if (disabled) return
    if (trimmedQuery) {
      setCollapsedInFilter((prev) => {
        const next = new Set(prev)
        if (open) next.delete(id)
        else next.add(id)
        return next
      })
    }
    const next = new Set(currentExpanded)
    if (open) next.add(id)
    else next.delete(id)
    commitExpanded(next)
  }

  function toggleFolder(id: string) {
    if (disabled) return
    const currentlyOpen = activeExpanded.has(id)
    setFolderOpen(id, !currentlyOpen)
  }

  function collapseAll() {
    if (!canCollapseAll) return
    commitExpanded(new Set())
    setNotice('Collapsed all folders')
  }

  function expandSiblings(parentId?: string) {
    if (disabled) return
    const siblings = rows.filter((r) => r.parentId === parentId && r.isFolder && !r.node.disabled)
    if (!siblings.length) return
    const next = new Set(currentExpanded)
    for (const s of siblings) next.add(s.node.id)
    commitExpanded(next)
  }

  function focusRow(index: number) {
    const target = rows[index]
    if (!target || target.node.disabled || disabled) return
    setFocusedId(target.node.id)
    const el = rowRefs.current.get(target.node.id)
    el?.focus({ preventScroll: true })
    scrollRowIntoView(scrollRef.current, el ?? null)
  }

  function startRename(node: FileTreeNode) {
    if (!onRename || disabled || node.disabled) return
    renameDoneRef.current = false
    setRenamingId(node.id)
    setRenameDraft(node.name)
    setNotice('')
  }

  function cancelRename(restoreFocus: boolean) {
    const id = renamingId
    if (!id || renameDoneRef.current) return
    renameDoneRef.current = true
    if (restoreFocus) {
      flushSync(() => {
        setRenamingId(null)
        setRenameDraft('')
      })
      rowRefs.current.get(id)?.focus({ preventScroll: true })
    } else {
      setRenamingId(null)
      setRenameDraft('')
    }
  }

  function commitRename(node: FileTreeNode, restoreFocus: boolean) {
    if (renameDoneRef.current) return
    const trimmed = renameDraft.trim()
    if (!trimmed) {
      if (restoreFocus) {
        respond(renameInputRef.current, 'refuse')
        setNotice('Name cannot be empty')
        renameInputRef.current?.focus()
        return
      }
      cancelRename(false)
      return
    }
    renameDoneRef.current = true
    if (trimmed !== node.name) {
      onRename?.(node.id, trimmed)
      setNotice(`Renamed to ${trimmed}`)
    }
    if (restoreFocus) {
      flushSync(() => {
        setRenamingId(null)
        setRenameDraft('')
      })
      rowRefs.current.get(node.id)?.focus({ preventScroll: true })
    } else {
      setRenamingId(null)
      setRenameDraft('')
    }
  }

  function handleRowKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, index: number) {
    if (disabled || event.defaultPrevented || event.nativeEvent.isComposing) return
    const target = event.target
    if (target instanceof HTMLElement && target.closest('input, textarea')) return

    const row = rows[index]
    if (!row || !enabledIndices.length) return

    const mod = event.metaKey || event.ctrlKey || event.altKey
    if (mod) return

    const rtl = Boolean(treeRef.current?.matches(':dir(rtl)'))
    const openKey = rtl ? 'ArrowLeft' : 'ArrowRight'
    const closeKey = rtl ? 'ArrowRight' : 'ArrowLeft'

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const nextIdx = enabledIndices.find((i) => i > index)
      if (nextIdx !== undefined) focusRow(nextIdx)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      let prevIdx: number | undefined
      for (let i = enabledIndices.length - 1; i >= 0; i--) {
        if (enabledIndices[i] < index) {
          prevIdx = enabledIndices[i]
          break
        }
      }
      if (prevIdx !== undefined) focusRow(prevIdx)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      focusRow(enabledIndices[0])
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      focusRow(enabledIndices[enabledIndices.length - 1])
      return
    }
    if (event.key === openKey) {
      event.preventDefault()
      if (row.isFolder && !row.node.disabled) {
        if (!row.isExpanded) {
          setFolderOpen(row.node.id, true)
        } else {
          const firstChildIdx = rows.findIndex((r, i) => i > index && r.parentId === row.node.id && !r.node.disabled)
          if (firstChildIdx >= 0) focusRow(firstChildIdx)
        }
      }
      return
    }
    if (event.key === closeKey) {
      event.preventDefault()
      if (row.isFolder && row.isExpanded && !row.node.disabled) {
        setFolderOpen(row.node.id, false)
      } else if (row.parentId) {
        const parentIdx = rows.findIndex((r) => r.node.id === row.parentId)
        if (parentIdx >= 0) focusRow(parentIdx)
      }
      return
    }
    if (event.key === '*') {
      event.preventDefault()
      expandSiblings(row.parentId)
      return
    }
    if (event.key === 'F2' && onRename && !row.node.disabled) {
      event.preventDefault()
      setSelected(row.node.id)
      startRename(row.node)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (row.node.disabled) return
      const el = rowRefs.current.get(row.node.id)
      if (el) pulse(el)
      setSelected(row.node.id)
      if (row.isFolder) toggleFolder(row.node.id)
      else onOpen?.(row.node)
      return
    }
    if (event.key === ' ') {
      event.preventDefault()
      if (row.node.disabled) return
      const el = rowRefs.current.get(row.node.id)
      if (el) pulse(el)
      setSelected(row.node.id)
      return
    }
    if (event.key.length === 1 && !event.repeat) {
      event.preventDefault()
      window.clearTimeout(typeaheadRef.current.timer)
      const nextBuffer = typeaheadRef.current.buffer + event.key.toLowerCase()
      typeaheadRef.current.buffer = nextBuffer
      typeaheadRef.current.timer = window.setTimeout(() => {
        typeaheadRef.current.buffer = ''
      }, 500)

      const startOffset = nextBuffer.length === 1 ? 1 : 0
      const findMatch = (prefix: string, offsetStart: number) => {
        for (let offset = offsetStart; offset <= rows.length; offset++) {
          const idx = (index + offset) % rows.length
          if (!rows[idx].node.disabled && rows[idx].node.name.toLowerCase().startsWith(prefix)) {
            return idx
          }
        }
        return -1
      }

      let matchIdx = findMatch(nextBuffer, startOffset)
      if (matchIdx < 0 && nextBuffer.length > 1) {
        typeaheadRef.current.buffer = event.key.toLowerCase()
        matchIdx = findMatch(typeaheadRef.current.buffer, 1)
      }
      if (matchIdx >= 0) focusRow(matchIdx)
    }
  }

  const totalCount = countAllNodes(items)

  return (
    <div
      className="iris ir-file-tree"
      data-disabled={disabled || undefined}
      aria-disabled={disabled || undefined}
    >
      <div className="ir-file-tree-head">
        <div className="ir-file-tree-title-group">
          <span className="ir-file-tree-title ir-cut">{label}</span>
          <span className="ir-value ir-file-tree-total">
            {trimmedQuery ? `${rows.length}/${totalCount}` : totalCount}
          </span>
        </div>
        <div className="ir-compact">
          {onRename && (
            <ActionKey
              aria-label={renameTarget ? `Rename ${renameTarget.node.name}` : 'Rename selected item'}
              title="Rename (F2)"
              disabled={!renameTarget || renamingId !== null}
              onClick={() => {
                if (renameTarget) startRename(renameTarget.node)
              }}
            >
              <Pencil size={14} aria-hidden />
            </ActionKey>
          )}
          <ActionKey
            aria-label="Collapse all folders"
            title="Collapse all folders"
            disabled={!canCollapseAll}
            onClick={collapseAll}
          >
            <ChevronsDownUp size={14} aria-hidden />
          </ActionKey>
        </div>
      </div>

      {searchable && (
        <div className="ir-file-tree-search">
          <div className="ir-file-tree-filter" data-disabled={disabled || undefined}>
            <Search size={14} aria-hidden />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              disabled={disabled}
              placeholder={searchPlaceholder}
              aria-label={`Filter ${label}`}
              onChange={(e) => {
                setQuery(e.target.value)
                if (collapsedInFilter.size) setCollapsedInFilter(new Set())
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.preventDefault()
                  setQuery('')
                  if (collapsedInFilter.size) setCollapsedInFilter(new Set())
                }
              }}
            />
            {query && !disabled && (
              <button
                type="button"
                {...pressFeedback}
                className="ir-close"
                aria-label="Clear filter"
                onClick={() => {
                  setQuery('')
                  if (collapsedInFilter.size) setCollapsedInFilter(new Set())
                  searchInputRef.current?.focus()
                }}
              >
                <X size={13} aria-hidden />
              </button>
            )}
          </div>
        </div>
      )}

      {rows.length > 0 ? (
        <div ref={scrollRef} className="ir-file-tree-scroll">
          <div
            ref={treeRef}
            className="ir-file-tree-list"
            role="tree"
            aria-label={label}
            aria-disabled={disabled || undefined}
          >
            {rows.map((row, index) => {
              const { node, depth, pos, size, isFolder, isExpanded, childCount } = row
              const isSelected = selected === node.id
              const isDisabled = Boolean(disabled || node.disabled)
              const isRenaming = renamingId === node.id
              const isTabTarget = !isDisabled && tabId === node.id
              const guides = depth > 1 ? Array.from({ length: depth - 1 }, (_, g) => g) : null

              return (
                <div
                  key={node.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(node.id, el)
                    else rowRefs.current.delete(node.id)
                  }}
                  role="treeitem"
                  tabIndex={isTabTarget ? 0 : -1}
                  aria-level={depth}
                  aria-posinset={pos}
                  aria-setsize={size}
                  aria-expanded={isFolder ? isExpanded : undefined}
                  aria-selected={isSelected}
                  aria-disabled={isDisabled || undefined}
                  data-folder={isFolder || undefined}
                  data-expanded={isExpanded || undefined}
                  data-selected={isSelected || undefined}
                  data-disabled={isDisabled || undefined}
                  data-renaming={isRenaming || undefined}
                  style={{ '--ir-depth': depth - 1 } as CSSProperties}
                  className="ir-file-tree-row"
                  {...(isRenaming ? {} : pressFeedback)}
                  onFocus={() => {
                    if (!isDisabled) setFocusedId(node.id)
                  }}
                  onPointerDown={(e) => {
                    if (isDisabled || isRenaming || e.button !== 0 || !e.isPrimary) return
                    fromPointer(e.currentTarget)
                  }}
                  onClick={() => {
                    if (isDisabled || isRenaming) return
                    setFocusedId(node.id)
                    setSelected(node.id)
                    rowRefs.current.get(node.id)?.focus({ preventScroll: true })
                    if (isFolder) toggleFolder(node.id)
                  }}
                  onDoubleClick={() => {
                    if (isDisabled || isRenaming) return
                    if (!isFolder) onOpen?.(node)
                  }}
                  onKeyDown={(e) => handleRowKeyDown(e, index)}
                >
                  {guides && (
                    <span className="ir-file-tree-guides" aria-hidden>
                      {guides.map((g) => (
                        <i key={g} style={{ '--ir-guide': g } as CSSProperties} />
                      ))}
                    </span>
                  )}

                  <span className="ir-contact ir-file-tree-lead" aria-hidden>
                    {isFolder ? (
                      <ChevronRight size={13} className="ir-file-tree-chevron" />
                    ) : (
                      <span className="ir-file-tree-spacer" />
                    )}
                    <span className="ir-file-tree-icon">{fileIconFor(node, isFolder, isExpanded)}</span>
                  </span>

                  {isRenaming ? (
                    <input
                      ref={renameInputRef}
                      type="text"
                      className="ir-file-tree-rename"
                      aria-label={`Rename ${node.name}`}
                      value={renameDraft}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => commitRename(node, false)}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          commitRename(node, true)
                        } else if (e.key === 'Escape') {
                          e.preventDefault()
                          cancelRename(true)
                        }
                      }}
                    />
                  ) : (
                    <span className="ir-file-tree-name ir-cut">
                      {node.name}
                      {node.status && <span className="ir-sr">, {STATUS_TEXT[node.status]}</span>}
                      {isFolder && (
                        <span className="ir-sr">
                          , {childCount} {childCount === 1 ? 'item' : 'items'}
                        </span>
                      )}
                    </span>
                  )}

                  {!isRenaming && (node.status || isFolder) && (
                    <span className="ir-file-tree-trail" aria-hidden>
                      {node.status && (
                        <span
                          className={node.tone ? 'ir-file-tree-status ir-tone' : 'ir-file-tree-status'}
                          data-status={node.status}
                          data-tone={node.tone}
                          title={STATUS_TEXT[node.status]}
                        >
                          {STATUS_CODE[node.status]}
                        </span>
                      )}
                      {isFolder && <span className="ir-value ir-file-tree-count">{childCount}</span>}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="ir-file-tree-empty" role="status">
          {empty ?? (trimmedQuery ? `No files match “${query.trim()}”` : 'No files')}
        </div>
      )}

      <span className="ir-sr" role="status" aria-live="polite">
        {notice}
      </span>
    </div>
  )
}
