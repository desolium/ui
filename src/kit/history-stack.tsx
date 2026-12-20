import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import Redo2 from 'lucide-react/icons/redo-2'
import Undo2 from 'lucide-react/icons/undo-2'
import { ActionKey, clamp, useValue, type ValueProps } from './shared'
import { fromPointer, pressFeedback, pulse } from './press'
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

  const safeFocused = count > 0 ? clamp(focusedIndex, 0, count - 1) : -1
  const canUndo = !disabled && count > 1 && current > 0
  const canRedo = !disabled && count > 1 && current < count - 1

  useEffect(() => {
    if (current < 0) return
    scrollRowIntoView(scrollRef.current, rowRefs.current.get(current) ?? null)
  }, [current])

  function jumpTo(nextIndex: number, source?: 'undo' | 'redo' | 'row') {
    if (disabled || count === 0) return
    const target = clamp(nextIndex, 0, count - 1)
    if (target === current) return

    const hitsStart = source === 'undo' && target === 0
    const hitsEnd = source === 'redo' && target === count - 1

    if (hitsStart || hitsEnd) {
      const origin = hitsStart ? undoRef.current : redoRef.current
      const wasPointer = Boolean(origin?.hasAttribute('data-ir-pointer'))
      flushSync(() => {
        setIndex(target)
        setFocusedIndex(target)
      })
      // Keep keyboard focus inside the header when the clicked Undo/Redo button becomes disabled.
      const fallbackBtn = hitsStart ? redoRef.current : undoRef.current
      if (fallbackBtn) {
        if (wasPointer) fromPointer(fallbackBtn)
        fallbackBtn.focus({ preventScroll: true })
      }
      respond(readoutRef.current, 'pop')
      setNotice(
        hitsStart
          ? `Reached initial state: ${entries[target].label} (1 of ${count})`
          : `Reached latest state: ${entries[target].label} (${count} of ${count})`
      )
    } else {
      setIndex(target)
      setFocusedIndex(target)
      setNotice('')
    }
  }

  function focusEntry(index: number) {
    if (disabled || count === 0) return
    const target = clamp(index, 0, count - 1)
    setFocusedIndex(target)
    const node = rowRefs.current.get(target)
    node?.focus({ preventScroll: true })
    scrollRowIntoView(scrollRef.current, node ?? null)
  }

  function handleRowKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, index: number) {
    if (disabled || count === 0 || event.defaultPrevented || event.nativeEvent.isComposing) return
    if (event.metaKey || event.ctrlKey || event.altKey) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (index < count - 1) focusEntry(index + 1)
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
      focusEntry(count - 1)
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const el = rowRefs.current.get(index)
      if (el) pulse(el)
      jumpTo(index, 'row')
    }
  }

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
              <div
                key={entry.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(index, el)
                  else rowRefs.current.delete(index)
                }}
                role="option"
                tabIndex={isTabTarget ? 0 : -1}
                aria-selected={state === 'current'}
                aria-current={state === 'current' ? 'step' : undefined}
                aria-disabled={disabled || undefined}
                data-state={state}
                data-first={index === 0 || undefined}
                data-last={index === count - 1 || undefined}
                className="ir-history-stack-row"
                {...pressFeedback}
                onFocus={() => {
                  if (!disabled) setFocusedIndex(index)
                }}
                onPointerDown={(e) => {
                  if (disabled || e.button !== 0 || !e.isPrimary) return
                  fromPointer(e.currentTarget)
                }}
                onClick={() => {
                  if (disabled) return
                  setFocusedIndex(index)
                  rowRefs.current.get(index)?.focus({ preventScroll: true })
                  jumpTo(index, 'row')
                }}
                onKeyDown={(e) => handleRowKeyDown(e, index)}
              >
                <span className="ir-history-stack-rail" aria-hidden>
                  <i className="ir-history-stack-line-top" />
                  <b className="ir-history-stack-node" />
                  <i className="ir-history-stack-line-bottom" />
                </span>

                <span className="ir-contact ir-history-stack-body">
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
