import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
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

  const currentSelected = selected ?? localSelected
  const selectedSet = new Set(currentSelected)
  const hasSelection = selectable && currentSelected.length > 0

  const enabledIndices: number[] = []
  for (let i = 0; i < items.length; i++) {
    if (!items[i].disabled) enabledIndices.push(i)
  }

  const activeItem = items.find((item) => item.id === active && !item.disabled)
  const focusedItem = items.find((item) => item.id === focusedId && !item.disabled)
  const tabId = activeItem?.id ?? focusedItem?.id ?? (enabledIndices.length ? items[enabledIndices[0]].id : '')

  useEffect(() => {
    if (!active) return
    scrollRowIntoList(scrollRef.current, rowRefs.current.get(active) ?? null)
  }, [active])

  function commitSelected(next: string[]) {
    if (selected === undefined) setLocalSelected(next)
    onSelectedChange?.(next)
  }

  function toggleItem(id: string) {
    if (!selectable) return
    const item = items.find((entry) => entry.id === id)
    if (!item || item.disabled) return
    const wasSelected = selectedSet.has(id)
    const next = wasSelected
      ? currentSelected.filter((entry) => entry !== id)
      : [...currentSelected, id]
    anchorRef.current = { id, checked: !wasSelected }
    commitSelected(next)
  }

  function selectRange(targetId: string) {
    if (!selectable) return
    const targetIndex = items.findIndex((entry) => entry.id === targetId)
    if (targetIndex < 0 || items[targetIndex].disabled) return
    const fallbackAnchor = active && items.some((entry) => entry.id === active) ? active : null
    const anchorId = anchorRef.current?.id ?? fallbackAnchor
    const anchorIndex = anchorId ? items.findIndex((entry) => entry.id === anchorId) : -1
    if (anchorIndex < 0) {
      toggleItem(targetId)
      return
    }
    const shouldCheck = anchorRef.current ? anchorRef.current.checked : true
    const start = Math.min(anchorIndex, targetIndex)
    const end = Math.max(anchorIndex, targetIndex)
    const rangeIds = new Set<string>()
    for (let i = start; i <= end; i++) {
      if (!items[i].disabled) rangeIds.add(items[i].id)
    }
    let next: string[]
    if (shouldCheck) {
      next = [...currentSelected]
      for (const id of rangeIds) {
        if (!selectedSet.has(id)) next.push(id)
      }
    } else {
      next = currentSelected.filter((id) => !rangeIds.has(id))
    }
    commitSelected(next)
  }

  function moveTo(index: number) {
    const next = items[index]
    if (!next || next.disabled) return
    setFocusedId(next.id)
    setActive(next.id)
    const target = targetRefs.current.get(next.id)
    target?.focus({ preventScroll: true })
    scrollRowIntoList(scrollRef.current, rowRefs.current.get(next.id) ?? null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>, index: number, onCheckbox: boolean) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    const el = event.target
    if (el instanceof HTMLElement && el.closest('input, textarea, select, [contenteditable]')) return

    const item = items[index]
    if (!item || !enabledIndices.length) return

    if (actions && isMenuKey(event)) {
      if (item.disabled || actions(item.id).length === 0) return
      event.preventDefault()
      const row = targetRefs.current.get(item.id)
      if (row) openContextMenuAt(row)
      return
    }

    const mod = event.metaKey || event.ctrlKey || event.altKey
    const key = event.key

    if (!mod && !event.shiftKey && (key === 'ArrowDown' || key === 'j' || key === 'J')) {
      event.preventDefault()
      const nextIndex = enabledIndices.find((i) => i > index)
      if (nextIndex !== undefined) moveTo(nextIndex)
      return
    }
    if (!mod && !event.shiftKey && (key === 'ArrowUp' || key === 'k' || key === 'K')) {
      event.preventDefault()
      let prevIndex: number | undefined
      for (let i = enabledIndices.length - 1; i >= 0; i--) {
        if (enabledIndices[i] < index) {
          prevIndex = enabledIndices[i]
          break
        }
      }
      if (prevIndex !== undefined) moveTo(prevIndex)
      return
    }
    if (!mod && key === 'Home') {
      event.preventDefault()
      moveTo(enabledIndices[0])
      return
    }
    if (!mod && key === 'End') {
      event.preventDefault()
      moveTo(enabledIndices[enabledIndices.length - 1])
      return
    }
    if (!mod && key === ' ') {
      event.preventDefault()
      if (item.disabled) return
      if (selectable) {
        if (event.shiftKey) selectRange(item.id)
        else toggleItem(item.id)
        const box = checkRefs.current.get(item.id)
        if (box) pulse(box)
      } else {
        setActive(item.id)
        const target = targetRefs.current.get(item.id)
        if (target) pulse(target)
      }
      return
    }
    if (!mod && key === 'Enter') {
      event.preventDefault()
      if (item.disabled) return
      setActive(item.id)
      const target = targetRefs.current.get(item.id)
      if (target) pulse(target)
      onOpen?.(item.id)
      return
    }
    if (selectable && !mod && (key === 'ArrowLeft' || key === 'ArrowRight')) {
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
  }

  /** Point the menu at the row under the pointer. False when there is none. */
  function pickMenuRow(target: EventTarget) {
    if (!(target instanceof Node)) return false
    const item = items.find((entry) => !entry.disabled && rowRefs.current.get(entry.id)?.contains(target))
    if (!item || !actions || actions(item.id).length === 0) return false
    setMenuId(item.id)
    return true
  }

  function handleRowClick(event: MouseEvent<HTMLDivElement>, item: ItemListItem) {
    if (item.disabled) return
    if (event.target instanceof Element && event.target.closest('.ir-item-list-check')) return
    setFocusedId(item.id)
    setActive(item.id)
    const target = targetRefs.current.get(item.id)
    if (target) {
      if (event.detail > 0) fromPointer(target)
      target.focus({ preventScroll: true })
    }
    scrollRowIntoList(scrollRef.current, rowRefs.current.get(item.id) ?? null)
    if (selectable && event.shiftKey) {
      selectRange(item.id)
    } else if (selectable && currentSelected.length === 0) {
      anchorRef.current = { id: item.id, checked: true }
    }
  }

  function handleRowDoubleClick(event: MouseEvent<HTMLDivElement>, item: ItemListItem) {
    if (item.disabled) return
    if (event.target instanceof Element && event.target.closest('.ir-item-list-check')) return
    setActive(item.id)
    onOpen?.(item.id)
  }

  function renderBody(item: ItemListItem) {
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
        {items.map((item, index) => {
          const isActive = active === item.id
          const isSelected = selectable && selectedSet.has(item.id)
          const isTabTarget = tabId === item.id

          if (selectable) {
            return (
              <div
                key={item.id}
                ref={(node) => {
                  if (node) rowRefs.current.set(item.id, node)
                  else rowRefs.current.delete(item.id)
                }}
                role="row"
                aria-rowindex={index + 1}
                aria-selected={isSelected}
                aria-disabled={item.disabled || undefined}
                className="ir-item-list-row"
                data-active={isActive || undefined}
                data-selected={isSelected || undefined}
                data-unread={item.unread || undefined}
                data-menu={menuRow === item.id || undefined}
                data-disabled={item.disabled || undefined}
                onMouseDown={(event) => {
                  if (event.shiftKey) event.preventDefault()
                }}
                onClick={(event) => handleRowClick(event, item)}
                onDoubleClick={(event) => handleRowDoubleClick(event, item)}
              >
                <div role="gridcell" className="ir-item-list-check-cell">
                  <button
                    ref={(node) => {
                      if (node) checkRefs.current.set(item.id, node)
                      else checkRefs.current.delete(item.id)
                    }}
                    type="button"
                    role="checkbox"
                    tabIndex={-1}
                    {...pressFeedback}
                    className="ir-item-list-check"
                    aria-checked={isSelected}
                    aria-label={'Select ' + item.title}
                    disabled={item.disabled}
                    onClick={(event) => {
                      event.stopPropagation()
                      if (item.disabled) return
                      if (event.shiftKey) selectRange(item.id)
                      else toggleItem(item.id)
                    }}
                    onKeyDown={(event) => handleKeyDown(event, index, true)}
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
                  ref={(node) => {
                    if (node) targetRefs.current.set(item.id, node)
                    else targetRefs.current.delete(item.id)
                  }}
                  role="gridcell"
                  tabIndex={item.disabled ? undefined : isTabTarget ? 0 : -1}
                  aria-current={isActive ? 'true' : undefined}
                  aria-disabled={item.disabled || undefined}
                  {...pressFeedback}
                  className="ir-item-list-cell"
                  onFocus={() => setFocusedId(item.id)}
                  onKeyDown={(event) => handleKeyDown(event, index, false)}
                >
                  {renderBody(item)}
                </div>
              </div>
            )
          }

          return (
            <div
              key={item.id}
              ref={(node) => {
                if (node) {
                  rowRefs.current.set(item.id, node)
                  targetRefs.current.set(item.id, node)
                } else {
                  rowRefs.current.delete(item.id)
                  targetRefs.current.delete(item.id)
                }
              }}
              role="option"
              tabIndex={item.disabled ? undefined : isTabTarget ? 0 : -1}
              aria-selected={isActive}
              aria-disabled={item.disabled || undefined}
              {...pressFeedback}
              className="ir-item-list-row"
              data-active={isActive || undefined}
              data-unread={item.unread || undefined}
              data-menu={menuRow === item.id || undefined}
              data-disabled={item.disabled || undefined}
              onFocus={() => setFocusedId(item.id)}
              onClick={(event) => handleRowClick(event, item)}
              onDoubleClick={(event) => handleRowDoubleClick(event, item)}
              onKeyDown={(event) => handleKeyDown(event, index, false)}
            >
              {renderBody(item)}
            </div>
          )
        })}
      </div>
    </div>
  )
  if (!actions) return list
  return (
    <ContextMenuArea
      label={'Actions for ' + (items.find((item) => item.id === menuId)?.title ?? label)}
      items={menuId ? actions(menuId) : []}
      onOpenChange={setMenuOpen}
    >
      {list}
    </ContextMenuArea>
  )
}
