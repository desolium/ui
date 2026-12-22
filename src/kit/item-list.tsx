import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { fromPointer, pressFeedback, pulse } from './press'
import { isMenuKey, openContextMenuAt } from './menu'
import { ContextMenuArea, type Action } from './overlays'
import { useValue, type Tone, type ValueProps } from './shared'

export interface ItemListItem {
  id: string
  title: string
  description?: string
  meta?: ReactNode
  icon?: ReactNode
  tone?: Tone
  unread?: boolean
  status?: ReactNode
  disabled?: boolean
}

export interface ItemListProps extends ValueProps<string> {
  label: string
  items: readonly ItemListItem[]
  onOpen?: (id: string) => void
  selectable?: boolean
  selected?: readonly string[]
  defaultSelected?: readonly string[]
  onSelectedChange?: (selected: string[]) => void
  empty?: ReactNode
  /** The menu of one row, on right click, long press or Shift+F10. Offer each action elsewhere too. */
  actions?: (id: string) => readonly Action[]
  /** Fill a pane edge to edge. The frame goes, and checkboxes share the icon's place. */
  plain?: boolean
}

function scrollRowIntoList(container: HTMLElement | null, row: HTMLElement | null) {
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

function ItemBody({ item }: { item: ItemListItem }) {
  const inlineStatus = !item.description && item.status
  const hasSub = Boolean(item.description || (!inlineStatus && item.status))
  return (
    <span className="ir-contact ir-item-list-body">
      {item.icon && (
        <span
          className={item.tone ? 'ir-item-list-icon ir-tone' : 'ir-item-list-icon'}
          data-tone={item.tone}
          aria-hidden="true"
        >
          {item.icon}
        </span>
      )}
      <span className="ir-item-list-copy">
        <span className="ir-item-list-head">
          <span className="ir-item-list-title-wrap">
            {item.unread && <span className="ir-item-list-dot" aria-hidden="true" />}
            <span className="ir-item-list-title">
              {item.unread && <span className="ir-sr">Unread: </span>}
              {item.title}
            </span>
          </span>
          {(inlineStatus || item.meta != null) && (
            <span className="ir-item-list-trail">
              {inlineStatus && <span className="ir-item-list-status">{item.status}</span>}
              {item.meta != null && <span className="ir-item-list-meta">{item.meta}</span>}
            </span>
          )}
        </span>
        {hasSub && (
          <span className="ir-item-list-sub">
            {item.description && <span className="ir-item-list-desc">{item.description}</span>}
            {!inlineStatus && item.status && <span className="ir-item-list-status">{item.status}</span>}
          </span>
        )}
      </span>
    </span>
  )
}

const ItemListRow = memo(function ItemListRow({
  item,
  index,
  selectable,
  isActive,
  isSelected,
  isTabTarget,
  isMenuRow,
  registerRow,
  registerTarget,
  registerCheck,
  onFocusId,
  onRowClick,
  onRowDoubleClick,
  onCheckClick,
  onKey,
}: {
  item: ItemListItem
  index: number
  selectable: boolean
  isActive: boolean
  isSelected: boolean
  isTabTarget: boolean
  isMenuRow: boolean
  registerRow: (id: string, node: HTMLDivElement | null) => void
  registerTarget: (id: string, node: HTMLDivElement | null) => void
  registerCheck: (id: string, node: HTMLButtonElement | null) => void
  onFocusId: (id: string) => void
  onRowClick: (event: MouseEvent<HTMLDivElement>, item: ItemListItem) => void
  onRowDoubleClick: (event: MouseEvent<HTMLDivElement>, item: ItemListItem) => void
  onCheckClick: (event: MouseEvent<HTMLButtonElement>, item: ItemListItem) => void
  onKey: (event: KeyboardEvent<HTMLElement>, index: number, onCheckbox: boolean) => void
}) {
  if (selectable) {
    return (
      <div
        ref={(node) => registerRow(item.id, node)}
        role="row"
        aria-rowindex={index + 1}
        aria-selected={isSelected}
        aria-disabled={item.disabled || undefined}
        className="ir-item-list-row"
        data-active={isActive || undefined}
        data-selected={isSelected || undefined}
        data-unread={item.unread || undefined}
        data-menu={isMenuRow || undefined}
        data-disabled={item.disabled || undefined}
        onMouseDown={(event) => {
          if (event.shiftKey) event.preventDefault()
        }}
        onClick={(event) => onRowClick(event, item)}
        onDoubleClick={(event) => onRowDoubleClick(event, item)}
      >
        <div role="gridcell" className="ir-item-list-check-cell">
          <button
            ref={(node) => registerCheck(item.id, node)}
            type="button"
            role="checkbox"
            tabIndex={-1}
            {...pressFeedback}
            className="ir-item-list-check"
            aria-checked={isSelected}
            aria-label={'Select ' + item.title}
            disabled={item.disabled}
            onClick={(event) => onCheckClick(event, item)}
            onKeyDown={(event) => onKey(event, index, true)}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                pathLength="1"
                d="M2.25 6.25 4.75 8.75 9.75 3.5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
        <div
          ref={(node) => registerTarget(item.id, node)}
          role="gridcell"
          tabIndex={item.disabled ? undefined : isTabTarget ? 0 : -1}
          aria-current={isActive ? 'true' : undefined}
          aria-disabled={item.disabled || undefined}
          {...pressFeedback}
          className="ir-item-list-cell"
          onFocus={() => onFocusId(item.id)}
          onKeyDown={(event) => onKey(event, index, false)}
        >
          <ItemBody item={item} />
        </div>
      </div>
    )
  }

  return (
    <div
      ref={(node) => {
        registerRow(item.id, node)
        registerTarget(item.id, node)
      }}
      role="option"
      tabIndex={item.disabled ? undefined : isTabTarget ? 0 : -1}
      aria-selected={isActive}
      aria-disabled={item.disabled || undefined}
      {...pressFeedback}
      className="ir-item-list-row"
      data-active={isActive || undefined}
      data-unread={item.unread || undefined}
      data-menu={isMenuRow || undefined}
      data-disabled={item.disabled || undefined}
      onFocus={() => onFocusId(item.id)}
      onClick={(event) => onRowClick(event, item)}
      onDoubleClick={(event) => onRowDoubleClick(event, item)}
      onKeyDown={(event) => onKey(event, index, false)}
    >
      <ItemBody item={item} />
    </div>
  )
})

export function ItemList({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  onOpen,
  selectable = false,
  selected,
  defaultSelected,
  onSelectedChange,
  empty,
  actions,
  plain,
}: ItemListProps) {
  const [active, setActive] = useValue<string>({ value, defaultValue, onValueChange }, '')
  const [localSelected, setLocalSelected] = useState<string[]>(() =>
    defaultSelected ? Array.from(new Set(defaultSelected)) : []
  )
  const [focusedId, setFocusedId] = useState(active)
  const [touch, setTouch] = useState(false)
  const [menuId, setMenuId] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())
  const targetRefs = useRef(new Map<string, HTMLDivElement>())
  const checkRefs = useRef(new Map<string, HTMLButtonElement>())
  const anchorRef = useRef<{ id: string; checked: boolean } | null>(null)
  const scrolledActiveRef = useRef('')

  const currentSelected = selected ?? localSelected
  const selectedSet = useMemo(() => new Set(currentSelected), [currentSelected])
  const hasSelection = selectable && currentSelected.length > 0

  const { enabledIndices, itemById, indexById } = useMemo(() => {
    const enabled: number[] = []
    const byId = new Map<string, ItemListItem>()
    const idxById = new Map<string, number>()
    for (let i = 0; i < items.length; i++) {
      const entry = items[i]
      byId.set(entry.id, entry)
      idxById.set(entry.id, i)
      if (!entry.disabled) enabled.push(i)
    }
    return { enabledIndices: enabled, itemById: byId, indexById: idxById }
  }, [items])

  const activeItem = active ? itemById.get(active) : undefined
  const focusedItem = focusedId ? itemById.get(focusedId) : undefined
  const tabId =
    (activeItem && !activeItem.disabled ? activeItem.id : undefined) ??
    (focusedItem && !focusedItem.disabled ? focusedItem.id : undefined) ??
    (enabledIndices.length ? items[enabledIndices[0]].id : '')

  useEffect(() => {
    if (!active) return
    if (scrolledActiveRef.current === active) {
      scrolledActiveRef.current = ''
      return
    }
    scrollRowIntoList(scrollRef.current, rowRefs.current.get(active) ?? null)
  }, [active])

  const stateRef = useRef({
    items,
    active,
    selectable,
    selected,
    currentSelected,
    selectedSet,
    enabledIndices,
    itemById,
    indexById,
    actions,
    setActive,
    onOpen,
    onSelectedChange,
  })
  stateRef.current = {
    items,
    active,
    selectable,
    selected,
    currentSelected,
    selectedSet,
    enabledIndices,
    itemById,
    indexById,
    actions,
    setActive,
    onOpen,
    onSelectedChange,
  }

  const commitSelected = useCallback((next: string[]) => {
    if (stateRef.current.selected === undefined) setLocalSelected(next)
    stateRef.current.onSelectedChange?.(next)
  }, [])

  const toggleItem = useCallback(
    (id: string) => {
      const { selectable: canSelect, itemById: byId, selectedSet: selSet, currentSelected: curSel } =
        stateRef.current
      if (!canSelect) return
      const item = byId.get(id)
      if (!item || item.disabled) return
      const wasSelected = selSet.has(id)
      const next = wasSelected ? curSel.filter((entry) => entry !== id) : [...curSel, id]
      anchorRef.current = { id, checked: !wasSelected }
      commitSelected(next)
    },
    [commitSelected]
  )

  const selectRange = useCallback(
    (targetId: string) => {
      const {
        selectable: canSelect,
        items: list,
        active: curActive,
        itemById: byId,
        indexById: idxById,
        selectedSet: selSet,
        currentSelected: curSel,
      } = stateRef.current
      if (!canSelect) return
      const targetIndex = idxById.get(targetId)
      if (targetIndex === undefined || list[targetIndex].disabled) return
      const fallbackAnchor = curActive && byId.has(curActive) ? curActive : null
      const anchorId = anchorRef.current?.id ?? fallbackAnchor
      const anchorIndex = anchorId ? idxById.get(anchorId) : undefined
      if (anchorIndex === undefined) {
        toggleItem(targetId)
        return
      }
      const shouldCheck = anchorRef.current ? anchorRef.current.checked : true
      const start = Math.min(anchorIndex, targetIndex)
      const end = Math.max(anchorIndex, targetIndex)
      const rangeIds = new Set<string>()
      for (let i = start; i <= end; i++) {
        if (!list[i].disabled) rangeIds.add(list[i].id)
      }
      let next: string[]
      if (shouldCheck) {
        next = [...curSel]
        for (const id of rangeIds) {
          if (!selSet.has(id)) next.push(id)
        }
      } else {
        next = curSel.filter((id) => !rangeIds.has(id))
      }
      commitSelected(next)
    },
    [commitSelected, toggleItem]
  )

  const moveTo = useCallback((index: number) => {
    const next = stateRef.current.items[index]
    if (!next || next.disabled) return
    scrolledActiveRef.current = next.id
    setFocusedId(next.id)
    stateRef.current.setActive(next.id)
    const target = targetRefs.current.get(next.id)
    target?.focus({ preventScroll: true })
    scrollRowIntoList(scrollRef.current, rowRefs.current.get(next.id) ?? null)
  }, [])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>, index: number, onCheckbox: boolean) => {
      if (event.defaultPrevented || event.nativeEvent.isComposing) return
      const el = event.target
      if (el instanceof HTMLElement && el.closest('input, textarea, select, [contenteditable]')) return

      const { items: list, enabledIndices: enabled, actions: rowActions, selectable: canSelect } =
        stateRef.current
      const item = list[index]
      if (!item || !enabled.length) return

      if (rowActions && isMenuKey(event)) {
        if (item.disabled || rowActions(item.id).length === 0) return
        event.preventDefault()
        const row = targetRefs.current.get(item.id)
        if (row) openContextMenuAt(row)
        return
      }

      const mod = event.metaKey || event.ctrlKey || event.altKey
      const key = event.key

      if (!mod && !event.shiftKey && (key === 'ArrowDown' || key === 'j' || key === 'J')) {
        event.preventDefault()
        const nextIndex = enabled.find((i) => i > index)
        if (nextIndex !== undefined) moveTo(nextIndex)
        return
      }
      if (!mod && !event.shiftKey && (key === 'ArrowUp' || key === 'k' || key === 'K')) {
        event.preventDefault()
        let prevIndex: number | undefined
        for (let i = enabled.length - 1; i >= 0; i--) {
          if (enabled[i] < index) {
            prevIndex = enabled[i]
            break
          }
        }
        if (prevIndex !== undefined) moveTo(prevIndex)
        return
      }
      if (!mod && key === 'Home') {
        event.preventDefault()
        moveTo(enabled[0])
        return
      }
      if (!mod && key === 'End') {
        event.preventDefault()
        moveTo(enabled[enabled.length - 1])
        return
      }
      if (!mod && key === ' ') {
        event.preventDefault()
        if (item.disabled) return
        if (canSelect) {
          if (event.shiftKey) selectRange(item.id)
          else toggleItem(item.id)
          const box = checkRefs.current.get(item.id)
          if (box) pulse(box)
        } else {
          stateRef.current.setActive(item.id)
          const target = targetRefs.current.get(item.id)
          if (target) pulse(target)
        }
        return
      }
      if (!mod && key === 'Enter') {
        event.preventDefault()
        if (item.disabled) return
        stateRef.current.setActive(item.id)
        const target = targetRefs.current.get(item.id)
        if (target) pulse(target)
        stateRef.current.onOpen?.(item.id)
        return
      }
      if (canSelect && !mod && (key === 'ArrowLeft' || key === 'ArrowRight')) {
        const rtl = Boolean(scrollRef.current?.matches(':dir(rtl)'))
        const toCheckbox = (key === 'ArrowLeft') !== rtl
        if (toCheckbox && !onCheckbox) {
          event.preventDefault()
          checkRefs.current.get(item.id)?.focus({ preventScroll: true })
        } else if (!toCheckbox && onCheckbox) {
          event.preventDefault()
          targetRefs.current.get(item.id)?.focus({ preventScroll: true })
        }
      }
    },
    [moveTo, selectRange, toggleItem]
  )

  /** Point the menu at the row under the pointer. False when there is none. */
  function pickMenuRow(target: EventTarget) {
    if (!(target instanceof Node) || !actions) return false
    const item = items.find((entry) => !entry.disabled && rowRefs.current.get(entry.id)?.contains(target))
    if (!item || actions(item.id).length === 0) return false
    setMenuId(item.id)
    return true
  }

  const handleRowClick = useCallback(
    (event: MouseEvent<HTMLDivElement>, item: ItemListItem) => {
      if (item.disabled) return
      if (event.target instanceof Element && event.target.closest('.ir-item-list-check')) return
      scrolledActiveRef.current = item.id
      setFocusedId(item.id)
      stateRef.current.setActive(item.id)
      const target = targetRefs.current.get(item.id)
      if (target) {
        if (event.detail > 0) fromPointer(target)
        target.focus({ preventScroll: true })
      }
      scrollRowIntoList(scrollRef.current, rowRefs.current.get(item.id) ?? null)
      if (stateRef.current.selectable && event.shiftKey) {
        selectRange(item.id)
      } else if (stateRef.current.selectable && stateRef.current.currentSelected.length === 0) {
        anchorRef.current = { id: item.id, checked: true }
      }
    },
    [selectRange]
  )

  const handleRowDoubleClick = useCallback((event: MouseEvent<HTMLDivElement>, item: ItemListItem) => {
    if (item.disabled) return
    if (event.target instanceof Element && event.target.closest('.ir-item-list-check')) return
    stateRef.current.setActive(item.id)
    stateRef.current.onOpen?.(item.id)
  }, [])

  const handleCheckClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>, item: ItemListItem) => {
      event.stopPropagation()
      if (item.disabled) return
      if (event.shiftKey) selectRange(item.id)
      else toggleItem(item.id)
    },
    [selectRange, toggleItem]
  )

  const registerRow = useCallback((id: string, node: HTMLDivElement | null) => {
    if (node) rowRefs.current.set(id, node)
    else rowRefs.current.delete(id)
  }, [])

  const registerTarget = useCallback((id: string, node: HTMLDivElement | null) => {
    if (node) targetRefs.current.set(id, node)
    else targetRefs.current.delete(id)
  }, [])

  const registerCheck = useCallback((id: string, node: HTMLButtonElement | null) => {
    if (node) checkRefs.current.set(id, node)
    else checkRefs.current.delete(id)
  }, [])

  if (!items.length) {
    return (
      <div className="iris ir-item-list" data-plain={plain || undefined} role="region" aria-label={label}>
        <div className="ir-item-list-empty" role="status">
          {empty ?? 'No items'}
        </div>
      </div>
    )
  }

  const menuRow = menuOpen ? menuId : ''
  const list = (
    <div
      className="iris ir-item-list"
      data-plain={plain || undefined}
      data-selectable={selectable || undefined}
      data-has-selection={hasSelection || undefined}
      data-touch={touch || undefined}
      onPointerDown={(event) => {
        if (event.pointerType === 'touch') setTouch(true)
        // A long press opens the menu without a contextmenu event.
        if (actions && event.pointerType !== 'mouse') pickMenuRow(event.target)
      }}
      onContextMenu={(event) => {
        if (actions && !pickMenuRow(event.target)) event.preventDefault()
      }}
    >
      <div
        ref={scrollRef}
        className="ir-item-list-scroll"
        role={selectable ? 'grid' : 'listbox'}
        aria-label={label}
        aria-multiselectable={selectable ? 'true' : undefined}
        aria-keyshortcuts={actions ? 'Shift+F10' : undefined}
        tabIndex={tabId ? undefined : 0}
      >
        {items.map((item, index) => (
          <ItemListRow
            key={item.id}
            item={item}
            index={index}
            selectable={selectable}
            isActive={active === item.id}
            isSelected={selectable && selectedSet.has(item.id)}
            isTabTarget={tabId === item.id}
            isMenuRow={menuRow === item.id}
            registerRow={registerRow}
            registerTarget={registerTarget}
            registerCheck={registerCheck}
            onFocusId={setFocusedId}
            onRowClick={handleRowClick}
            onRowDoubleClick={handleRowDoubleClick}
            onCheckClick={handleCheckClick}
            onKey={handleKeyDown}
          />
        ))}
      </div>
    </div>
  )
  if (!actions) return list
  return (
    <ContextMenuArea
      label={'Actions for ' + (itemById.get(menuId)?.title ?? label)}
      items={menuId ? actions(menuId) : []}
      onOpenChange={setMenuOpen}
    >
      {list}
    </ContextMenuArea>
  )
}
