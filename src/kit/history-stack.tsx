import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import Redo2 from 'lucide-react/icons/redo-2'
import Undo2 from 'lucide-react/icons/undo-2'
import { ActionKey, clamp, useValue, type ValueProps } from './shared'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'

export interface HistoryEntry {
  id: string
  label: string
  detail?: string
  timestamp?: string
  icon?: ReactNode
}

export interface HistoryStackProps extends ValueProps<number> {
  label: string
  entries: readonly HistoryEntry[]
  empty?: ReactNode
  disabled?: boolean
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

interface HistoryStackRowProps {
  entry: HistoryEntry
  index: number
  state: 'past' | 'current' | 'undone'
  isFirst: boolean
  isLast: boolean
  isTabTarget: boolean
  disabled: boolean
  onRegisterRow: (index: number, el: HTMLDivElement | null) => void
  onRowFocus: (index: number) => void
  onRowClick: (index: number) => void
  onRowKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>, index: number) => void
}

const HistoryStackRow = memo(function HistoryStackRow({
  entry,
  index,
  state,
  isFirst,
  isLast,
  isTabTarget,
  disabled,
  onRegisterRow,
  onRowFocus,
  onRowClick,
  onRowKeyDown,
}: HistoryStackRowProps) {
  return (
    <div
      ref={(el) => onRegisterRow(index, el)}
      role="option"
      tabIndex={isTabTarget ? 0 : -1}
      aria-selected={state === 'current'}
      aria-current={state === 'current' ? 'step' : undefined}
      aria-disabled={disabled || undefined}
      data-state={state}
      data-first={isFirst || undefined}
      data-last={isLast || undefined}
      className="ir-history-stack-row"
      {...(disabled ? {} : pressFeedback)}
      onFocus={() => {
        if (!disabled) onRowFocus(index)
      }}
      onClick={() => {
        if (!disabled) onRowClick(index)
      }}
      onKeyDown={(e) => onRowKeyDown(e, index)}
    >
      <span className="ir-history-stack-rail" aria-hidden>
        <i className="ir-history-stack-line-top" />
        <b className="ir-history-stack-node" />
        <i className="ir-history-stack-line-bottom" />
      </span>

      <span className="ir-history-stack-body">
        {entry.icon && (
          <span className="ir-history-stack-icon" aria-hidden>
            {entry.icon}
          </span>
        )}
        <span className="ir-history-stack-copy">
          <span className="ir-history-stack-label ir-cut">
            {entry.label}
            {state === 'undone' && <span className="ir-sr">, undone</span>}
            {state === 'current' && <span className="ir-sr">, current state</span>}
          </span>
          {entry.detail && <span className="ir-history-stack-detail ir-cut">{entry.detail}</span>}
        </span>
        {entry.timestamp && <span className="ir-value ir-history-stack-time">{entry.timestamp}</span>}
      </span>
    </div>
  )
})

export function HistoryStack({
  label,
  entries,
  empty,
  disabled,
  ...props
}: HistoryStackProps) {
  const count = entries.length
  const fallback = count > 0 ? count - 1 : 0
  const [raw, setIndex] = useValue<number>(props, fallback)
  const current = count > 0 ? clamp(Math.round(Number.isFinite(raw) ? raw : fallback), 0, count - 1) : -1

  const [focusedIndex, setFocusedIndex] = useState<number>(current >= 0 ? current : 0)
  const [notice, setNotice] = useState('')

  const scrollRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<number, HTMLDivElement>())
  const undoRef = useRef<HTMLButtonElement>(null)
  const redoRef = useRef<HTMLButtonElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const lastNoticeRef = useRef('')

  const safeFocused = count > 0 ? clamp(focusedIndex, 0, count - 1) : -1
  const canUndo = !disabled && count > 1 && current > 0
  const canRedo = !disabled && count > 1 && current < count - 1

  useEffect(() => {
    if (current < 0) return
    scrollRowIntoView(scrollRef.current, rowRefs.current.get(current) ?? null)
    const list = scrollRef.current
    if (!list || !list.contains(list.ownerDocument.activeElement)) {
      setFocusedIndex(current)
    }
  }, [current])

  const announce = useCallback((message: string) => {
    if (!message) {
      lastNoticeRef.current = ''
      setNotice('')
      return
    }
    const next = message === lastNoticeRef.current ? message + '\u200b' : message
    lastNoticeRef.current = next
    setNotice(next)
  }, [])

  const stateRef = useRef({
    disabled: Boolean(disabled),
    count,
    current,
    entries,
    setIndex,
  })
  stateRef.current = {
    disabled: Boolean(disabled),
    count,
    current,
    entries,
    setIndex,
  }

  const jumpTo = useCallback(
    (nextIndex: number, source?: 'undo' | 'redo' | 'row') => {
      const s = stateRef.current
      if (s.disabled || s.count === 0) return
      const target = clamp(nextIndex, 0, s.count - 1)
      if (target === s.current) return

      const hitsStart = source === 'undo' && target === 0
      const hitsEnd = source === 'redo' && target === s.count - 1

      if (hitsStart || hitsEnd) {
        const origin = hitsStart ? undoRef.current : redoRef.current
        const doc = origin?.ownerDocument
        const wasFocused = Boolean(origin && doc?.activeElement === origin)
        const wasPointer = Boolean(origin?.hasAttribute('data-ir-pointer'))
        flushSync(() => {
          s.setIndex(target)
          setFocusedIndex(target)
        })
        // Keep keyboard focus inside the header when the clicked Undo/Redo button becomes disabled.
        const fallbackBtn = hitsStart ? redoRef.current : undoRef.current
        if (origin?.disabled && fallbackBtn && !fallbackBtn.disabled && wasFocused) {
          if (wasPointer) fromPointer(fallbackBtn)
          fallbackBtn.focus({ preventScroll: true })
        }
        respond(readoutRef.current, 'pop')
        announce(
          hitsStart
            ? `Reached initial state: ${s.entries[target].label} (1 of ${s.count})`
            : `Reached latest state: ${s.entries[target].label} (${s.count} of ${s.count})`
        )
      } else {
        s.setIndex(target)
        setFocusedIndex(target)
        if (s.count > 1 && (target === 0 || target === s.count - 1)) {
          respond(readoutRef.current, 'pop')
        }
        announce('')
      }
    },
    [announce]
  )

  const focusEntry = useCallback((index: number) => {
    const s = stateRef.current
    if (s.disabled || s.count === 0) return
    const target = clamp(index, 0, s.count - 1)
    setFocusedIndex(target)
    const node = rowRefs.current.get(target)
    node?.focus({ preventScroll: true })
    scrollRowIntoView(scrollRef.current, node ?? null)
  }, [])

  const handleRegisterRow = useCallback((index: number, el: HTMLDivElement | null) => {
    if (el) rowRefs.current.set(index, el)
    else rowRefs.current.delete(index)
  }, [])

  const handleRowFocus = useCallback((index: number) => {
    setFocusedIndex(index)
  }, [])

  const handleRowClick = useCallback(
    (index: number) => {
      setFocusedIndex(index)
      rowRefs.current.get(index)?.focus({ preventScroll: true })
      jumpTo(index, 'row')
    },
    [jumpTo]
  )

  const handleRowKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>, index: number) => {
      const s = stateRef.current
      if (s.disabled || s.count === 0 || event.defaultPrevented || event.nativeEvent.isComposing) return
      if (event.metaKey || event.ctrlKey || event.altKey) return

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (index < s.count - 1) focusEntry(index + 1)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        if (index > 0) focusEntry(index - 1)
        return
      }
      if (event.key === 'Home') {
        event.preventDefault()
        focusEntry(0)
        return
      }
      if (event.key === 'End') {
        event.preventDefault()
        focusEntry(s.count - 1)
        return
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        jumpTo(index, 'row')
      }
    },
    [focusEntry, jumpTo]
  )

  return (
    <div
      className="iris ir-history-stack"
      data-disabled={disabled || undefined}
      aria-disabled={disabled || undefined}
    >
      <div className="ir-history-stack-head">
        <div className="ir-history-stack-title-group">
          <span className="ir-history-stack-title ir-cut">{label}</span>
          <span
            ref={readoutRef}
            className="ir-value ir-history-stack-count"
            data-limit={count > 0 && (current === 0 || current === count - 1) ? 'true' : undefined}
          >
            {count > 0 ? `${current + 1} of ${count}` : '0 of 0'}
          </span>
        </div>
        <div className="ir-compact">
          <ActionKey
            ref={undoRef}
            aria-label="Undo"
            title="Undo"
            disabled={!canUndo}
            onClick={() => jumpTo(current - 1, 'undo')}
          >
            <Undo2 size={14} aria-hidden />
          </ActionKey>
          <ActionKey
            ref={redoRef}
            aria-label="Redo"
            title="Redo"
            disabled={!canRedo}
            onClick={() => jumpTo(current + 1, 'redo')}
          >
            <Redo2 size={14} aria-hidden />
          </ActionKey>
        </div>
      </div>

      {count > 0 ? (
        <div
          ref={scrollRef}
          className="ir-history-stack-scroll"
          role="listbox"
          aria-label={label}
          aria-disabled={disabled || undefined}
        >
          {entries.map((entry, index) => {
            const state = index < current ? 'past' : index === current ? 'current' : 'undone'
            const isTabTarget = !disabled && safeFocused === index

            return (
              <HistoryStackRow
                key={entry.id}
                entry={entry}
                index={index}
                state={state}
                isFirst={index === 0}
                isLast={index === count - 1}
                isTabTarget={isTabTarget}
                disabled={Boolean(disabled)}
                onRegisterRow={handleRegisterRow}
                onRowFocus={handleRowFocus}
                onRowClick={handleRowClick}
                onRowKeyDown={handleRowKeyDown}
              />
            )
          })}
        </div>
      ) : (
        <div className="ir-history-stack-empty" role="status">
          {empty ?? 'No history yet'}
        </div>
      )}

      <span className="ir-sr" role="status" aria-live="polite">
        {notice}
      </span>
    </div>
  )
}
