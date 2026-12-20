import {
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
    const colonIndex = stripped.indexOf(':')
    if (colonIndex > 0) {
      const k = stripped.slice(0, colonIndex).trim()
      const v = unquote(stripped.slice(colonIndex + 1))
      if (k && !/\s/.test(k)) pairs.push({ key: k, value: v })
    }
  }
  return pairs
}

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
  const prevErrorRef = useRef(error)

  const limit =
    maxRows !== undefined && Number.isFinite(maxRows) && maxRows >= 0
      ? Math.floor(maxRows)
      : Infinity
  const atMax = rows.length >= limit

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
    const pending = pendingFocusRef.current
    if (!pending) return
    pendingFocusRef.current = null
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

  function nextId(existing: readonly KeyValueEntry[]): string {
    const used = new Set(existing.map((entry) => entry.id))
    let candidate = ''
    do {
      idCounterRef.current += 1
      candidate = `kv-${idCounterRef.current}`
    } while (used.has(candidate))
    return candidate
  }

  function updateRow(id: string, patch: Partial<KeyValueEntry>) {
    if (disabled || readOnly) return
    setRows(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function addRow() {
    if (disabled || readOnly) return
    if (atMax) {
      respond(rootRef.current, 'refuse')
      setStatus(`Maximum of ${limit} pairs reached.`)
      return
    }
    const id = nextId(rows)
    const entry: KeyValueEntry = {
      id,
      key: '',
      value: '',
      ...(maskSecrets ? { secret: true } : {}),
      ...(toggleable ? { enabled: true } : {}),
    }
    pendingFocusRef.current = { kind: 'key', id }
    setRows([...rows, entry])
    setStatus('Added new pair.')
  }

  function removeRow(index: number) {
    if (disabled || readOnly) return
    const target = rows[index]
    if (!target) return
    pendingFocusRef.current = { kind: 'after-remove', index }
    setRevealed((prev) => {
      if (!prev.has(target.id)) return prev
      const next = new Set(prev)
      next.delete(target.id)
      return next
    })
    setRows(rows.filter((_, i) => i !== index))
    setStatus(`Removed ${target.key.trim() || 'pair'}.`)
  }

  function toggleReveal(id: string, labelName: string) {
    setRevealed((prev) => {
      const next = new Set(prev)
      const nowShown = !next.has(id)
      if (nowShown) next.add(id)
      else next.delete(id)
      setStatus(nowShown ? `Revealed ${labelName}.` : `Masked ${labelName}.`)
      return next
    })
  }

  function handleSmartPaste(
    event: ClipboardEvent<HTMLInputElement>,
    rowIndex: number,
    sourceField: 'key' | 'value'
  ) {
    if (disabled || readOnly) return
    const rawText = event.clipboardData.getData('text/plain')
    if (!rawText) return
    const hasNewline = /[\r\n]/.test(rawText)
    const parsed = parseKeyValuePaste(rawText)
    if (parsed.length === 0) return

    // Intercept multi-line KEY=VALUE pastes from either field, or single-line KEY=VALUE pasted into a key field.
    const shouldSplit = parsed.length > 1 || (sourceField === 'key' && (hasNewline || rawText.includes('=') || /^[^\s:]+:\s+/.test(rawText.trim())))
    if (!shouldSplit) return

    event.preventDefault()
    const row = rows[rowIndex]
    const replaceCurrent = Boolean(row && !row.key.trim() && !row.value)
    const room = Number.isFinite(limit)
      ? Math.max(0, limit - rows.length + (replaceCurrent ? 1 : 0))
      : parsed.length
    const accepted = parsed.slice(0, room)
    const skipped = parsed.length - accepted.length

    if (accepted.length === 0) {
      respond(rootRef.current, 'refuse')
      setStatus(`Maximum of ${limit} pairs reached.`)
      return
    }

    const built: KeyValueEntry[] = []
    const tracker = [...rows]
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
          ...(maskSecrets ? { secret: true } : {}),
          ...(toggleable ? { enabled: true } : {}),
        }
        tracker.push(nextEntry)
        built.push(nextEntry)
      }
    }

    const nextRows = [
      ...rows.slice(0, replaceCurrent ? rowIndex : rowIndex + 1),
      ...built,
      ...rows.slice(rowIndex + 1),
    ]
    const lastInserted = built[built.length - 1]
    if (lastInserted) pendingFocusRef.current = { kind: 'key', id: lastInserted.id }
    setRows(nextRows)
    if (skipped > 0) {
      respond(rootRef.current, 'refuse')
      setStatus(`Pasted ${accepted.length} ${accepted.length === 1 ? 'pair' : 'pairs'}; ${skipped} skipped at limit.`)
    } else {
      respond(listRef.current, 'glow')
      setStatus(`Pasted ${accepted.length} ${accepted.length === 1 ? 'pair' : 'pairs'}.`)
    }
  }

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
            {rows.map((row, index) => {
              const rowEnabled = row.enabled !== false
              const isSecret = row.secret === true || (maskSecrets && row.secret !== false)
              const isRevealed = revealed.has(row.id)
              const isDup = isDuplicateRow(row)
              const rowName = row.key.trim() || `row ${index + 1}`

              return (
                <div
                  key={row.id}
                  data-row-id={row.id}
                  className="ir-key-value-editor-row"
                  data-inactive={!rowEnabled || undefined}
                  data-duplicate={isDup || undefined}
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
                      onClick={() => updateRow(row.id, { enabled: !rowEnabled })}
                    >
                      <span className="ir-key-value-editor-check" data-checked={rowEnabled || undefined}>
                        <Check size={12} aria-hidden />
                      </span>
                    </button>
                  )}

                  <div
                    className="ir-key-value-editor-field ir-key-value-editor-key"
                    data-duplicate={isDup || undefined}
                    data-disabled={disabled || undefined}
                  >
                    <input
                      type="text"
                      aria-label={`${keyLabel} ${index + 1}`}
                      aria-invalid={isDup || undefined}
                      aria-describedby={isDup ? dupNoteId : undefined}
                      placeholder={keyPlaceholder}
                      value={row.key}
                      disabled={disabled}
                      readOnly={readOnly}
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(event) => updateRow(row.id, { key: event.currentTarget.value })}
                      onPaste={(event) => handleSmartPaste(event, index, 'key')}
                    />
                    {isDup && (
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
                      onChange={(event) => updateRow(row.id, { value: event.currentTarget.value })}
                      onPaste={(event) => handleSmartPaste(event, index, 'value')}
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
                        onClick={() => toggleReveal(row.id, rowName)}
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
                      onClick={() => removeRow(index)}
                    >
                      <span className="ir-contact">
                        <Trash2 size={14} aria-hidden />
                      </span>
                    </button>
                  )}
                </div>
              )
            })}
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
