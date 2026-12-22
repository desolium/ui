import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
} from 'react'
import Check from 'lucide-react/icons/check'
import CircleAlert from 'lucide-react/icons/circle-alert'
import Eye from 'lucide-react/icons/eye'
import EyeOff from 'lucide-react/icons/eye-off'
import Plus from 'lucide-react/icons/plus'
import Trash2 from 'lucide-react/icons/trash-2'
import { pressFeedback } from './press'
import { respond } from './respond'
import { useValue, type ValueProps } from './shared'

export interface KeyValueEntry {
  id: string
  key: string
  value: string
  secret?: boolean
  enabled?: boolean
}

export interface KeyValueEditorProps extends ValueProps<KeyValueEntry[]> {
  label: string
  keyLabel?: string
  valueLabel?: string
  keyPlaceholder?: string
  valuePlaceholder?: string
  addLabel?: string
  maskSecrets?: boolean
  toggleable?: boolean
  caseInsensitiveKeys?: boolean
  maxRows?: number
  hint?: string
  error?: string
  disabled?: boolean
  readOnly?: boolean
  className?: string
}

interface ParsedPair {
  key: string
  value: string
}

function unquote(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length >= 2) {
    const first = trimmed[0]
    const last = trimmed[trimmed.length - 1]
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1)
    }
  }
  return trimmed
}

function parseKeyValuePaste(raw: string): ParsedPair[] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  const pairs: ParsedPair[] = []
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const stripped = line.replace(/^export\s+/i, '')
    const eqIndex = stripped.indexOf('=')
    if (eqIndex > 0) {
      const k = stripped.slice(0, eqIndex).trim()
      const v = unquote(stripped.slice(eqIndex + 1))
      if (k) pairs.push({ key: k, value: v })
      continue
    }
    const colonMatch = stripped.match(/^([^\s:]+):(?:\s+(.*)|\s*)$/)
    if (colonMatch) {
      const k = colonMatch[1]
      const v = unquote(colonMatch[2] ?? '')
      if (k) pairs.push({ key: k, value: v })
    }
  }
  return pairs
}

interface KeyValueRowProps {
  row: KeyValueEntry
  index: number
  keyLabel: string
  valueLabel: string
  keyPlaceholder: string
  valuePlaceholder: string
  maskSecrets: boolean
  toggleable: boolean
  isRevealed: boolean
  isDuplicate: boolean
  dupNoteId: string
  disabled?: boolean
  readOnly?: boolean
  onUpdate: (id: string, patch: Partial<KeyValueEntry>) => void
  onRemove: (index: number) => void
  onToggleReveal: (id: string, labelName: string) => void
  onSmartPaste: (event: ClipboardEvent<HTMLInputElement>, rowIndex: number, sourceField: 'key' | 'value') => void
}

const KeyValueRow = memo(function KeyValueRow({
  row,
  index,
  keyLabel,
  valueLabel,
  keyPlaceholder,
  valuePlaceholder,
  maskSecrets,
  toggleable,
  isRevealed,
  isDuplicate,
  dupNoteId,
  disabled,
  readOnly,
  onUpdate,
  onRemove,
  onToggleReveal,
  onSmartPaste,
}: KeyValueRowProps) {
  const rowEnabled = row.enabled !== false
  const isSecret = row.secret === true || (maskSecrets && row.secret !== false)
  const rowName = row.key.trim() || `row ${index + 1}`

  return (
    <div
      data-row-id={row.id}
      className="ir-key-value-editor-row"
      data-inactive={!rowEnabled || undefined}
      data-duplicate={isDuplicate || undefined}
    >
      {toggleable && (
        <button
          {...pressFeedback}
          type="button"
          role="checkbox"
          aria-checked={rowEnabled}
          aria-label={`Enable ${rowName}`}
          className="ir-key-value-editor-toggle"
          disabled={disabled || readOnly}
          onClick={() => onUpdate(row.id, { enabled: !rowEnabled })}
        >
          <span className="ir-key-value-editor-check" data-checked={rowEnabled || undefined}>
            <Check size={12} aria-hidden />
          </span>
        </button>
      )}

      <div
        className="ir-key-value-editor-field ir-key-value-editor-key"
        data-duplicate={isDuplicate || undefined}
        data-disabled={disabled || undefined}
      >
        <input
          type="text"
          aria-label={`${keyLabel} ${index + 1}`}
          aria-invalid={isDuplicate || undefined}
          aria-describedby={isDuplicate ? dupNoteId : undefined}
          placeholder={keyPlaceholder}
          value={row.key}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onUpdate(row.id, { key: event.currentTarget.value })}
          onPaste={(event) => onSmartPaste(event, index, 'key')}
        />
        {isDuplicate && (
          <span className="ir-key-value-editor-dup-icon" title="Duplicate key" aria-hidden>
            <CircleAlert size={14} />
          </span>
        )}
      </div>

      <div
        className="ir-key-value-editor-field ir-key-value-editor-value"
        data-disabled={disabled || undefined}
      >
        <input
          type={isSecret && !isRevealed ? 'password' : 'text'}
          aria-label={`${valueLabel} for ${rowName}`}
          placeholder={valuePlaceholder}
          value={row.value}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onUpdate(row.id, { value: event.currentTarget.value })}
          onPaste={(event) => onSmartPaste(event, index, 'value')}
        />
        {isSecret && (
          <button
            {...pressFeedback}
            type="button"
            className="ir-key-value-editor-icon-btn"
            aria-label={isRevealed ? `Mask ${rowName}` : `Reveal ${rowName}`}
            aria-pressed={isRevealed}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onToggleReveal(row.id, rowName)}
          >
            <span key={isRevealed ? 'hide' : 'show'} className="ir-contact ir-change">
              {isRevealed ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
            </span>
          </button>
        )}
      </div>

      {!readOnly && (
        <button
          {...pressFeedback}
          type="button"
          className="ir-key-value-editor-remove"
          aria-label={`Remove ${rowName}`}
          disabled={disabled}
          onClick={() => onRemove(index)}
        >
          <span className="ir-contact">
            <Trash2 size={14} aria-hidden />
          </span>
        </button>
      )}
    </div>
  )
})

export function KeyValueEditor({
  label,
  keyLabel = 'Key',
  valueLabel = 'Value',
  keyPlaceholder = 'KEY_NAME',
  valuePlaceholder = 'Value',
  addLabel = 'Add pair',
  maskSecrets = false,
  toggleable = false,
  caseInsensitiveKeys = false,
  maxRows,
  hint,
  error,
  disabled,
  readOnly,
  className = '',
  ...props
}: KeyValueEditorProps) {
  const baseId = useId()
  const labelId = baseId + '-label'
  const noteId = baseId + '-note'
  const dupNoteId = baseId + '-dup'

  const [rows, setRows] = useValue<KeyValueEntry[]>(props, [])
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set())
  const [status, setStatus] = useState('')

  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const idCounterRef = useRef(0)
  const pendingFocusRef = useRef<
    | { kind: 'key'; id: string }
    | { kind: 'after-remove'; index: number }
    | null
  >(null)
  const focusExpireTimerRef = useRef(0)
  const lastStatusRef = useRef('')
  const prevErrorRef = useRef(error)

  const rowsRef = useRef(rows)
  const setRowsRef = useRef(setRows)
  const revealedRef = useRef(revealed)
  rowsRef.current = rows
  setRowsRef.current = setRows
  revealedRef.current = revealed

  const limit =
    maxRows !== undefined && Number.isFinite(maxRows) && maxRows >= 0
      ? Math.floor(maxRows)
      : Infinity
  const atMax = rows.length >= limit

  const configRef = useRef({ disabled, readOnly, maskSecrets, toggleable, limit })
  configRef.current = { disabled, readOnly, maskSecrets, toggleable, limit }

  const announce = useCallback((message: string) => {
    const next = message === lastStatusRef.current ? message + '\u200b' : message
    lastStatusRef.current = next
    setStatus(next)
  }, [])

  const scheduleFocus = useCallback((pending: { kind: 'key'; id: string } | { kind: 'after-remove'; index: number }) => {
    pendingFocusRef.current = pending
    window.clearTimeout(focusExpireTimerRef.current)
    // Clear stale focus request if a controlled parent declines the row update.
    focusExpireTimerRef.current = window.setTimeout(() => {
      pendingFocusRef.current = null
    }, 0)
  }, [])

  useEffect(() => () => window.clearTimeout(focusExpireTimerRef.current), [])

  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows) {
      if (row.enabled === false) continue
      const normalized = caseInsensitiveKeys ? row.key.trim().toLowerCase() : row.key.trim()
      if (!normalized) continue
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1)
    }
    const dups = new Set<string>()
    for (const [key, count] of counts) {
      if (count > 1) dups.add(key)
    }
    return dups
  }, [rows, caseInsensitiveKeys])

  const duplicateCount = duplicateKeys.size

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = error
    if (!hadError && error && !disabled) respond(rootRef.current, 'refuse')
  }, [error, disabled])

  useEffect(() => {
    setRevealed((prev) => {
      if (prev.size === 0) return prev
      const ids = new Set(rows.map((entry) => entry.id))
      let pruned = false
      for (const id of prev) {
        if (!ids.has(id)) {
          pruned = true
          break
        }
      }
      if (!pruned) return prev
      const next = new Set<string>()
      for (const id of prev) {
        if (ids.has(id)) next.add(id)
      }
      return next
    })
  }, [rows])

  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending) return
    pendingFocusRef.current = null
    window.clearTimeout(focusExpireTimerRef.current)
    if (pending.kind === 'key') {
      const target = listRef.current?.querySelector<HTMLInputElement>(
        `[data-row-id="${CSS.escape(pending.id)}"] .ir-key-value-editor-key input`
      )
      target?.focus()
      return
    }
    const removeButtons = listRef.current?.querySelectorAll<HTMLButtonElement>(
      '.ir-key-value-editor-remove:enabled'
    )
    if (removeButtons && removeButtons.length > 0) {
      const nextBtn = removeButtons[pending.index] ?? removeButtons[pending.index - 1]
      if (nextBtn) {
        nextBtn.focus()
        return
      }
    }
    addBtnRef.current?.focus()
  }, [rows])

  const nextId = useCallback((existing: readonly KeyValueEntry[]): string => {
    const used = new Set(existing.map((entry) => entry.id))
    let candidate = ''
    do {
      idCounterRef.current += 1
      candidate = `kv-${idCounterRef.current}`
    } while (used.has(candidate))
    return candidate
  }, [])

  const updateRow = useCallback((id: string, patch: Partial<KeyValueEntry>) => {
    const { disabled: isDisabled, readOnly: isReadOnly } = configRef.current
    if (isDisabled || isReadOnly) return
    setRowsRef.current(rowsRef.current.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }, [])

  const addRow = useCallback(() => {
    const { disabled: isDisabled, readOnly: isReadOnly, maskSecrets: mask, toggleable: toggle, limit: max } =
      configRef.current
    if (isDisabled || isReadOnly) return
    const currentRows = rowsRef.current
    if (currentRows.length >= max) {
      respond(rootRef.current, 'refuse')
      announce(`Maximum of ${max} pairs reached.`)
      return
    }
    const id = nextId(currentRows)
    const entry: KeyValueEntry = {
      id,
      key: '',
      value: '',
      ...(mask ? { secret: true } : {}),
      ...(toggle ? { enabled: true } : {}),
    }
    scheduleFocus({ kind: 'key', id })
    setRowsRef.current([...currentRows, entry])
    announce('Added new pair.')
  }, [announce, nextId, scheduleFocus])

  const removeRow = useCallback(
    (index: number) => {
      const { disabled: isDisabled, readOnly: isReadOnly } = configRef.current
      if (isDisabled || isReadOnly) return
      const currentRows = rowsRef.current
      const target = currentRows[index]
      if (!target) return
      scheduleFocus({ kind: 'after-remove', index })
      setRevealed((prev) => {
        if (!prev.has(target.id)) return prev
        const next = new Set(prev)
        next.delete(target.id)
        return next
      })
      setRowsRef.current(currentRows.filter((_, i) => i !== index))
      announce(`Removed ${target.key.trim() || 'pair'}.`)
    },
    [announce, scheduleFocus]
  )

  const toggleReveal = useCallback(
    (id: string, labelName: string) => {
      const nowShown = !revealedRef.current.has(id)
      setRevealed((prev) => {
        const next = new Set(prev)
        if (nowShown) next.add(id)
        else next.delete(id)
        return next
      })
      announce(nowShown ? `Revealed ${labelName}.` : `Masked ${labelName}.`)
    },
    [announce]
  )

  const handleSmartPaste = useCallback(
    (
      event: ClipboardEvent<HTMLInputElement>,
      rowIndex: number,
      sourceField: 'key' | 'value'
    ) => {
      const { disabled: isDisabled, readOnly: isReadOnly, maskSecrets: mask, toggleable: toggle, limit: max } =
        configRef.current
      if (isDisabled || isReadOnly) return
      const rawText = event.clipboardData.getData('text/plain')
      if (!rawText) return
      const hasNewline = /[\r\n]/.test(rawText)
      const parsed = parseKeyValuePaste(rawText)
      if (parsed.length === 0) return

      // Intercept multi-line KEY=VALUE pastes from either field, or single-line KEY=VALUE pasted into a key field.
      const shouldSplit =
        parsed.length > 1 ||
        (sourceField === 'key' &&
          (hasNewline || rawText.includes('=') || /^[^\s:]+:\s+/.test(rawText.trim())))
      if (!shouldSplit) return

      event.preventDefault()
      const currentRows = rowsRef.current
      const row = currentRows[rowIndex]
      const replaceCurrent = Boolean(row && !row.key.trim() && !row.value)
      const room = Number.isFinite(max)
        ? Math.max(0, max - currentRows.length + (replaceCurrent ? 1 : 0))
        : parsed.length
      const accepted = parsed.slice(0, room)
      const skipped = parsed.length - accepted.length

      if (accepted.length === 0) {
        respond(rootRef.current, 'refuse')
        announce(`Maximum of ${max} pairs reached.`)
        return
      }

      const built: KeyValueEntry[] = []
      const tracker = [...currentRows]
      for (let i = 0; i < accepted.length; i++) {
        const pair = accepted[i]
        if (i === 0 && replaceCurrent && row) {
          built.push({
            ...row,
            key: pair.key,
            value: pair.value,
          })
        } else {
          const id = nextId(tracker)
          const nextEntry: KeyValueEntry = {
            id,
            key: pair.key,
            value: pair.value,
            ...(mask ? { secret: true } : {}),
            ...(toggle ? { enabled: true } : {}),
          }
          tracker.push(nextEntry)
          built.push(nextEntry)
        }
      }

      const nextRows = [
        ...currentRows.slice(0, replaceCurrent ? rowIndex : rowIndex + 1),
        ...built,
        ...currentRows.slice(rowIndex + 1),
      ]
      const lastInserted = built[built.length - 1]
      if (lastInserted) scheduleFocus({ kind: 'key', id: lastInserted.id })
      setRowsRef.current(nextRows)
      if (skipped > 0) {
        respond(rootRef.current, 'refuse')
        announce(
          `Pasted ${accepted.length} ${accepted.length === 1 ? 'pair' : 'pairs'}; ${skipped} skipped at limit.`
        )
      } else {
        respond(listRef.current, 'glow')
        announce(`Pasted ${accepted.length} ${accepted.length === 1 ? 'pair' : 'pairs'}.`)
      }
    },
    [announce, nextId, scheduleFocus]
  )

  const note = error || hint
  const isDuplicateRow = (row: KeyValueEntry) => {
    if (row.enabled === false) return false
    const normalized = caseInsensitiveKeys ? row.key.trim().toLowerCase() : row.key.trim()
    return Boolean(normalized && duplicateKeys.has(normalized))
  }

  return (
    <div
      ref={rootRef}
      className={'iris ir-key-value-editor' + (className ? ' ' + className : '')}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={[note && noteId, duplicateCount > 0 && dupNoteId].filter(Boolean).join(' ') || undefined}
      data-disabled={disabled || undefined}
      data-readonly={readOnly || undefined}
      data-error={!!error || undefined}
      data-toggleable={toggleable || undefined}
    >
      <div className="ir-key-value-editor-head">
        <span id={labelId} className="ir-key-value-editor-title">
          {label}
        </span>
        <div className="ir-key-value-editor-meta">
          {duplicateCount > 0 && (
            <span id={dupNoteId} className="ir-key-value-editor-dup-badge" role="status">
              <CircleAlert size={13} aria-hidden />
              <span>
                {duplicateCount} duplicate {duplicateCount === 1 ? 'key' : 'keys'}
              </span>
            </span>
          )}
          <span className="ir-value ir-key-value-editor-count">
            {Number.isFinite(limit) ? `${rows.length}/${limit}` : `${rows.length} ${rows.length === 1 ? 'pair' : 'pairs'}`}
          </span>
        </div>
      </div>

      <div ref={listRef} className="ir-key-value-editor-surface">
        {rows.length > 0 && (
          <div className="ir-key-value-editor-cols" aria-hidden>
            {toggleable && <span className="ir-key-value-editor-col-toggle" />}
            <span>{keyLabel}</span>
            <span>{valueLabel}</span>
            {!readOnly && <span className="ir-key-value-editor-col-action" />}
          </div>
        )}

        {rows.length === 0 ? (
          <div className="ir-key-value-editor-empty">
            No pairs yet.{!readOnly && !disabled ? ' Add a row or paste KEY=VALUE lines.' : ''}
          </div>
        ) : (
          <div className="ir-key-value-editor-rows">
            {rows.map((row, index) => (
              <KeyValueRow
                key={row.id}
                row={row}
                index={index}
                keyLabel={keyLabel}
                valueLabel={valueLabel}
                keyPlaceholder={keyPlaceholder}
                valuePlaceholder={valuePlaceholder}
                maskSecrets={maskSecrets}
                toggleable={toggleable}
                isRevealed={revealed.has(row.id)}
                isDuplicate={isDuplicateRow(row)}
                dupNoteId={dupNoteId}
                disabled={disabled}
                readOnly={readOnly}
                onUpdate={updateRow}
                onRemove={removeRow}
                onToggleReveal={toggleReveal}
                onSmartPaste={handleSmartPaste}
              />
            ))}
          </div>
        )}

        {!readOnly && (
          <div className="ir-key-value-editor-foot">
            <button
              ref={addBtnRef}
              {...pressFeedback}
              type="button"
              className="ir-key-value-editor-add"
              disabled={disabled || atMax}
              onClick={addRow}
            >
              <span className="ir-contact">
                <Plus size={14} aria-hidden />
                <span>{addLabel}</span>
              </span>
            </button>
            <span className="ir-key-value-editor-paste-hint">Paste KEY=VALUE lines to split</span>
          </div>
        )}
      </div>

      {note && (
        <span
          id={noteId}
          className="ir-hint ir-key-value-editor-note"
          data-error={!!error || undefined}
          aria-live="polite"
        >
          {error && <CircleAlert size={14} aria-hidden />}
          <span>{note}</span>
        </span>
      )}

      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
    </div>
  )
}
