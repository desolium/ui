import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import CircleAlert from 'lucide-react/icons/circle-alert'
import Pencil from 'lucide-react/icons/pencil'
import { pressFeedback } from './press'
import { respond } from './respond'
import { useValue, type ValueProps } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

const INSERT_TYPES = new Set([
  'insertText',
  'insertFromPaste',
  'insertFromDrop',
  'insertReplacementText',
  'insertFromYank',
  'insertFromPasteAsQuotation',
])

export interface InlineEditProps extends ValueProps<string> {
  label: string
  placeholder?: string
  validate?: (value: string) => string | undefined
  maxLength?: number
  disabled?: boolean
}

export function InlineEdit({
  label,
  placeholder = 'Enter value…',
  validate,
  maxLength,
  disabled,
  ...props
}: InlineEditProps) {
  const [value, set] = useValue(props, '')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [limitNotice, setLimitNotice] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closingRef = useRef(false)
  const returnFocusRef = useRef(false)
  const justSavedRef = useRef(false)
  const composingRef = useRef(false)
  const repeatingRef = useRef(false)
  const pasteLenRef = useRef<number | null>(null)
  const announcedRef = useRef(false)
  const errorId = useId()
  const limitId = useId()
  const active = editing && !disabled
  const limit =
    maxLength != null && Number.isFinite(maxLength) && maxLength >= 0 ? Math.floor(maxLength) : undefined
  const atLimit = active && limit != null && draft.length >= limit

  useEffect(() => {
    if (disabled && editing) {
      returnFocusRef.current = false
      justSavedRef.current = false
      setEditing(false)
      setError(undefined)
    }
  }, [disabled, editing])

  useBeforePaint(() => {
    closingRef.current = false
    if (active) {
      const input = inputRef.current
      if (input) {
        input.focus()
        input.select()
      }
    } else {
      repeatingRef.current = false
      announcedRef.current = false
      setLimitNotice('')
      if (returnFocusRef.current) {
        returnFocusRef.current = false
        triggerRef.current?.focus()
      }
      if (justSavedRef.current) {
        justSavedRef.current = false
        respond(triggerRef.current, 'glow')
      }
    }
  }, [active])

  useEffect(() => {
    announcedRef.current = false
    setLimitNotice('')
  }, [limit])

  useEffect(() => {
    const el = inputRef.current
    if (!active || !el || limit == null) return
    const cap = limit
    function onBeforeInput(event: InputEvent) {
      if (event.defaultPrevented || !el || el.disabled || el.readOnly) return
      if (event.isComposing || composingRef.current || !INSERT_TYPES.has(event.inputType)) return
      let added = 0
      if (event.inputType === 'insertFromPaste') {
        const pasted = event.data ?? event.dataTransfer?.getData('text/plain')
        added = pasted != null ? pasted.replace(/[\r\n]/g, '').length : (pasteLenRef.current ?? 0)
        pasteLenRef.current = null
      } else {
        const raw = event.data ?? event.dataTransfer?.getData('text/plain') ?? ''
        const incoming = raw.replace(/[\r\n]/g, '')
        // WebKit pre-truncates insertText data to "" when remaining capacity is 0.
        added = event.inputType === 'insertText' ? Math.max(1, incoming.length) : incoming.length
      }
      if (added <= 0) return
      const start = el.selectionStart ?? el.value.length
      const end = el.selectionEnd ?? el.value.length
      const selected = Math.max(0, end - start)
      if (el.value.length - selected + added <= cap) return
      if (repeatingRef.current) return
      respond(el, 'refuse')
      respond(el, 'glow')
      if (!announcedRef.current) {
        announcedRef.current = true
        const notice = cap === 1 ? '1 character limit reached' : `${cap} character limit reached`
        setLimitNotice(notice)
        setAnnouncement(notice)
      }
    }
    el.addEventListener('beforeinput', onBeforeInput)
    return () => el.removeEventListener('beforeinput', onBeforeInput)
  }, [active, limit])

  function start() {
    if (disabled) return
    closingRef.current = false
    returnFocusRef.current = false
    justSavedRef.current = false
    composingRef.current = false
    repeatingRef.current = false
    announcedRef.current = false
    setDraft(value)
    setError(undefined)
    setLimitNotice('')
    setAnnouncement('')
    setEditing(true)
  }

  function commit(fromKeyboard: boolean) {
    const problem = validate?.(draft)
    if (problem) {
      if (fromKeyboard) {
        setError(problem)
        respond(inputRef.current, 'refuse')
        return
      }
      // Blur with an invalid value discards the draft and restores the committed value.
      setDraft(value)
      setError(undefined)
      setEditing(false)
      return
    }
    const changed = !Object.is(draft, value)
    if (fromKeyboard) {
      closingRef.current = true
      returnFocusRef.current = true
    }
    if (changed) {
      justSavedRef.current = true
      setAnnouncement(label + ' saved')
    }
    setError(undefined)
    setEditing(false)
    set(draft)
  }

  function cancel() {
    closingRef.current = true
    returnFocusRef.current = true
    justSavedRef.current = false
    setDraft(value)
    setError(undefined)
    setEditing(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    repeatingRef.current = event.repeat
    if (event.nativeEvent.isComposing || composingRef.current || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) commit(true)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
  }

  const empty = !value
  const display = empty ? placeholder : value
  const describedBy = error ? errorId : limitNotice ? limitId : undefined

  return (
    <div className="iris ir-inline-edit" data-editing={active || undefined} data-disabled={disabled || undefined}>
      {active ? (
        <input
          ref={inputRef}
          type="text"
          className="ir-inline-edit-input"
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          maxLength={maxLength}
          data-error={!!error}
          data-limit={atLimit || undefined}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            const next = event.currentTarget.value
            setDraft(next)
            if (limit != null && next.length < limit && announcedRef.current) {
              announcedRef.current = false
              setLimitNotice('')
              setAnnouncement('')
            }
            if (error !== undefined) setError(validate?.(next))
          }}
          onKeyDown={onKeyDown}
          onKeyUp={() => {
            repeatingRef.current = false
          }}
          onPaste={(event) => {
            if (limit != null) {
              pasteLenRef.current = event.clipboardData.getData('text').replace(/[\r\n]/g, '').length
              queueMicrotask(() => {
                pasteLenRef.current = null
              })
            }
          }}
          onBlur={() => {
            repeatingRef.current = false
            composingRef.current = false
            if (!closingRef.current) commit(false)
          }}
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={() => {
            composingRef.current = false
          }}
        />
      ) : (
        <button
          {...pressFeedback}
          ref={triggerRef}
          type="button"
          className="ir-inline-edit-trigger"
          disabled={disabled}
          data-empty={empty || undefined}
          aria-label={label + ': ' + display}
          onClick={start}
        >
          <span className="ir-inline-edit-content">
            <span className="ir-inline-edit-value">{display}</span>
            {!disabled && <Pencil size={14} className="ir-inline-edit-icon" aria-hidden />}
          </span>
        </button>
      )}
      {active && error && (
        <span id={errorId} className="ir-inline-edit-error" role="alert">
          <CircleAlert size={14} aria-hidden />
          <span>{error}</span>
        </span>
      )}
      {active && !error && limitNotice && (
        <span id={limitId} className="ir-inline-edit-note">
          {limitNotice}
        </span>
      )}
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
    </div>
  )
}
