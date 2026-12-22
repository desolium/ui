import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  type SyntheticEvent,
  type TextareaHTMLAttributes,
} from 'react'
import * as P from 'radix-ui/popover'
import { Command } from 'cmdk'
import Eye from 'lucide-react/icons/eye'
import EyeOff from 'lucide-react/icons/eye-off'
import CircleAlert from 'lucide-react/icons/circle-alert'
import Search from 'lucide-react/icons/search'
import X from 'lucide-react/icons/x'
import ChevronsUpDown from 'lucide-react/icons/chevrons-up-down'
import Keyboard from 'lucide-react/icons/keyboard'
import { TextField, type TextFieldProps } from './fields'
import { Button, type Choice, type ChoiceProps } from './controls'
import { ActionKey, clamp, useValue, type ValueProps } from './shared'
import { pressFeedback } from './press'
import { respond } from './respond'

function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}

function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) event.preventDefault()
}

function pressField(event: PointerEvent<HTMLDivElement>) {
  if (event.target instanceof Element && event.target.closest('button')) return
  pressFeedback.onPointerDownCapture(event)
}

export type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'suffix'>
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
  { disabled, ...props },
  ref
) {
  const [visible, show] = useState(false)
  const [toggled, markToggled] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <TextField
      ref={ref}
      autoComplete="current-password"
      {...props}
      disabled={disabled}
      type={visible ? 'text' : 'password'}
      suffix={
        <ActionKey
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            markToggled(true)
            show((v) => !v)
          }}
        >
          <span key={visible ? 'hide' : 'show'} className={toggled ? 'ir-change' : undefined}>
            <Icon size={17} aria-hidden />
          </span>
        </ActionKey>
      }
    />
  )
})

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: string
  error?: string
}
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  {
    label,
    hint,
    error,
    id,
    className = '',
    rows = 3,
    maxLength,
    onChange,
    onKeyDown,
    onKeyUp,
    onPaste,
    onBlur,
    onCompositionStart,
    onCompositionEnd,
    defaultValue,
    value,
    ...props
  },
  ref
) {
  const fallback = useId()
  const inputId = id ?? fallback
  const [length, set] = useState(String(defaultValue ?? '').length)
  const [limitStatus, setLimitStatus] = useState('')
  const areaRef = useRef<HTMLTextAreaElement | null>(null)
  const counterRef = useRef<HTMLSpanElement>(null)
  const composingRef = useRef(false)
  const repeatRef = useRef(false)
  const pasteLenRef = useRef<number | null>(null)
  const announcedRef = useRef(false)
  const collidedRef = useRef(false)
  const prevErrorRef = useRef(error)

  const count = value != null ? String(value).length : length
  const prevCountRef = useRef(count)
  const limit =
    maxLength != null && Number.isFinite(maxLength) && maxLength >= 0 ? Math.floor(maxLength) : undefined
  const atLimit = limit != null && count >= limit
  const nearLimit =
    limit != null &&
    limit > 0 &&
    count < limit &&
    (count / limit >= 0.85 || (limit > 2 && limit - count <= 1))
  const note = error || hint
  const description = [
    props['aria-describedby'],
    limit != null && inputId + '-count',
    note && inputId + '-note',
  ]
    .filter(Boolean)
    .join(' ')

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = error
    if (!hadError && error && !props.disabled) respond(areaRef.current, 'refuse')
  }, [error, props.disabled])

  useEffect(() => {
    if (limit == null || count < limit) {
      announcedRef.current = false
      setLimitStatus('')
    }
    prevCountRef.current = count
  }, [count, limit])

  useEffect(() => {
    announcedRef.current = false
    setLimitStatus('')
    if (value === undefined && limit != null && areaRef.current) {
      set(areaRef.current.value.length)
    }
  }, [limit])

  useEffect(() => {
    const el = areaRef.current
    if (!el || limit == null) return
    const handleBeforeInput = (e: InputEvent) => {
      if (e.defaultPrevented || el.disabled || el.readOnly) return
      if (e.isComposing || composingRef.current || e.inputType === 'insertCompositionText') return
      if (!e.inputType.startsWith('insert')) return
      let incoming = 0
      if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') {
        incoming = 1
      } else if (e.inputType === 'insertFromPaste') {
        const pasted = e.data ?? e.dataTransfer?.getData('text/plain')
        incoming = pasted != null ? pasted.replace(/\r\n?/g, '\n').length : (pasteLenRef.current ?? 0)
        pasteLenRef.current = null
      } else if (e.inputType === 'insertFromDrop') {
        const dropped = e.data ?? e.dataTransfer?.getData('text/plain') ?? ''
        incoming = dropped.replace(/\r\n?/g, '\n').length
      } else if (e.inputType === 'insertText') {
        // WebKit pre-truncates insertText data to "" when remaining capacity is 0.
        const raw = e.data ? e.data.replace(/\r\n?/g, '\n').length : 0
        incoming = Math.max(1, raw)
      } else {
        incoming = e.data ? e.data.replace(/\r\n?/g, '\n').length : 0
      }
      if (incoming <= 0) return
      const start = el.selectionStart ?? el.value.length
      const end = el.selectionEnd ?? start
      const selected = Math.max(0, end - start)
      if (el.value.length - selected + incoming > limit) {
        if (repeatRef.current) return
        collidedRef.current = true
        queueMicrotask(() => {
          collidedRef.current = false
        })
        respond(el, 'refuse')
        respond(counterRef.current, 'pop')
        if (!announcedRef.current) {
          announcedRef.current = true
          setLimitStatus(limit === 1 ? '1 character limit reached.' : `${limit} character limit reached.`)
        }
      }
    }
    el.addEventListener('beforeinput', handleBeforeInput)
    return () => el.removeEventListener('beforeinput', handleBeforeInput)
  }, [limit])

  return (
    <div className="iris ir-field">
      <div className="ir-row ir-field-head">
        <label htmlFor={inputId}>{label}</label>
        {limit != null && (
          <span
            ref={counterRef}
            id={inputId + '-count'}
            className="ir-value"
            data-near={nearLimit || undefined}
            data-limit={atLimit || undefined}
            aria-label={`${count} of ${limit} characters`}
          >
            {count}/{limit}
          </span>
        )}
      </div>
      <textarea
        ref={(node) => {
          areaRef.current = node
          if (typeof ref === 'function') ref(node)
          else if (ref) ref.current = node
        }}
        {...props}
        className={'ir-input ir-area ' + className}
        id={inputId}
        rows={rows}
        maxLength={maxLength}
        onCompositionStart={(e) => {
          composingRef.current = true
          onCompositionStart?.(e)
        }}
        onCompositionEnd={(e) => {
          composingRef.current = false
          onCompositionEnd?.(e)
        }}
        onKeyDown={(e) => {
          repeatRef.current = e.repeat
          onKeyDown?.(e)
        }}
        onKeyUp={(e) => {
          repeatRef.current = false
          onKeyUp?.(e)
        }}
        onBlur={(e) => {
          repeatRef.current = false
          composingRef.current = false
          if (announcedRef.current) {
            announcedRef.current = false
            setLimitStatus('')
          }
          onBlur?.(e)
        }}
        onPaste={(e) => {
          if (limit != null) {
            const text = e.clipboardData.getData('text').replace(/\r\n/g, '\n')
            pasteLenRef.current = text.length
            queueMicrotask(() => {
              pasteLenRef.current = null
            })
          }
          onPaste?.(e)
        }}
        onChange={(e) => {
          if (limit != null) {
            const nextLength = e.target.value.length
            if (!collidedRef.current && prevCountRef.current < limit && nextLength >= limit) {
              respond(counterRef.current, 'pop')
            }
            if (value === undefined) set(nextLength)
          }
          onChange?.(e)
        }}
        defaultValue={defaultValue}
        value={value}
        data-disabled={props.disabled || undefined}
        data-error={!!error}
        data-limit={atLimit || undefined}
        aria-invalid={!!error || props['aria-invalid']}
        aria-describedby={description || undefined}
      />
      {note && (
        <span className="ir-hint" aria-live="polite" id={inputId + '-note'}>
          {error && <CircleAlert size={14} aria-hidden />}
          <span>{note}</span>
        </span>
      )}
      {limit != null && (
        <span className="ir-sr" role="status" aria-atomic="true">
          {limitStatus}
        </span>
      )}
    </div>
  )
})

export interface PinInputProps extends ValueProps<string> {
  label: string
  length?: number
  disabled?: boolean
  name?: string
  onComplete?: (code: string) => void
}
export function PinInput({ label, length = 6, name, disabled, onComplete, ...props }: PinInputProps) {
  const size = Number.isFinite(length) ? clamp(Math.floor(length), 1, 8) : 6
  const [value, set] = useValue(props, '')
  const clean = (s: string) => s.replace(/\D/g, '').slice(0, size)
  const code = clean(value)
  const [selection, setSelection] = useState<[number, number]>([code.length, code.length])
  const [focused, setFocused] = useState(false)
  const [edited, setEdited] = useState(false)
  const [status, setStatus] = useState('')
  const pinRef = useRef<HTMLLabelElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cellRefs = useRef<(HTMLSpanElement | null)[]>([])
  const waveTimers = useRef<number[]>([])
  const refusedRef = useRef(false)
  const pendingCaret = useRef<number | null>(null)
  const pendingLanded = useRef<{ expected: string; indices: number[]; complete: boolean } | null>(null)

  function clearWave() {
    for (const id of waveTimers.current) window.clearTimeout(id)
    waveTimers.current = []
  }

  function playWave() {
    clearWave()
    for (let i = 0; i < size; i++) {
      const id = window.setTimeout(() => {
        respond(cellRefs.current[i], 'glow')
      }, i * 45)
      waveTimers.current.push(id)
    }
  }

  useEffect(() => clearWave, [])

  useEffect(() => {
    if (disabled) {
      clearWave()
      setFocused(false)
      refusedRef.current = false
    }
  }, [disabled])

  useEffect(() => {
    if (pendingCaret.current === null) return
    const pos = pendingCaret.current
    pendingCaret.current = null
    const el = inputRef.current
    if (el && el.ownerDocument.activeElement === el) {
      el.setSelectionRange(pos, pos)
    }
  }, [code])

  useEffect(() => {
    const pending = pendingLanded.current
    if (!pending) return
    pendingLanded.current = null
    if (pending.expected !== code) return
    if (pending.complete) {
      if (pending.indices.length === 1) {
        respond(cellRefs.current[pending.indices[0]]?.firstElementChild, 'pop')
      }
      playWave()
    } else {
      for (const i of pending.indices) {
        respond(cellRefs.current[i]?.firstElementChild, 'pop')
      }
    }
  }, [code])

  function syncSelection(el: HTMLInputElement | null, fallback = code.length) {
    if (!el) return
    const start = clamp(el.selectionStart ?? fallback, 0, size)
    const end = clamp(el.selectionEnd ?? start, start, size)
    setSelection((prev) => (prev[0] === start && prev[1] === end ? prev : [start, end]))
  }

  const [selStart, selEnd] = selection
  const isFocused = focused && !disabled
  const hasRange = isFocused && selEnd > selStart
  const activeIndex = clamp(selStart, 0, size - 1)

  function refuseNonDigit(wholeRow = false) {
    const target =
      wholeRow || hasRange ? pinRef.current : (cellRefs.current[activeIndex] ?? pinRef.current)
    respond(target, 'refuse')
    if (!refusedRef.current) {
      refusedRef.current = true
      setStatus('Digits only.')
    }
  }

  function commit(raw: string, nextCaret?: number, explicitLanded?: number[]) {
    const next = clean(raw)
    const complete = next !== code && next.length === size
    let indices: number[] = []
    if (next !== code) {
      refusedRef.current = false
      if (next.length < size) {
        clearWave()
        setStatus('')
      }
      if (explicitLanded) {
        indices = explicitLanded.filter((i) => i >= 0 && i < next.length)
      } else if (next.length >= code.length) {
        const caretIdx = (nextCaret ?? next.length) - 1
        if (next.length === code.length + 1 && caretIdx >= 0 && caretIdx < next.length) {
          indices = [caretIdx]
        } else {
          for (let i = 0; i < next.length; i++) {
            if (next[i] !== code[i]) indices.push(i)
          }
        }
      }
      if (indices.length || complete) {
        pendingLanded.current = { expected: next, indices, complete }
      }
    }
    setEdited(true)
    set(next)
    const pos = clamp(nextCaret ?? next.length, 0, next.length)
    pendingCaret.current = pos
    setSelection((prev) => (prev[0] === pos && prev[1] === pos ? prev : [pos, pos]))
    if (complete) {
      setStatus('Code complete.')
      onComplete?.(next)
    }
  }

  return (
    <label
      ref={pinRef}
      className="iris ir-pin"
      data-disabled={disabled || undefined}
      data-compact={size > 6 || undefined}
      data-complete={code.length === size || undefined}
    >
      <input
        ref={inputRef}
        name={name}
        disabled={disabled}
        aria-label={label}
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        value={code}
        onFocus={(e) => {
          setFocused(true)
          const end = code.length
          e.currentTarget.setSelectionRange(end, end)
          setSelection((prev) => (prev[0] === end && prev[1] === end ? prev : [end, end]))
        }}
        onBlur={() => {
          setFocused(false)
          refusedRef.current = false
        }}
        onKeyDown={(e) => {
          if (disabled || e.nativeEvent.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return
          if (e.key.length === 1 && !/^\d$/.test(e.key)) {
            e.preventDefault()
            if (!e.repeat) refuseNonDigit(false)
          }
        }}
        onChange={(e) => {
          const raw = e.target.value
          const rawPos = e.target.selectionStart ?? raw.length
          const digitsBefore = raw.slice(0, rawPos).replace(/\D/g, '').length
          if (/\D/.test(raw) && clean(raw) === code) {
            refuseNonDigit(false)
            return
          }
          commit(raw, digitsBefore)
        }}
        onSelect={(e) => syncSelection(e.currentTarget)}
        onKeyUp={(e) => syncSelection(e.currentTarget)}
        onPaste={(e) => {
          const rawText = e.clipboardData.getData('text')
          const digits = rawText.replace(/\D/g, '')
          if (!digits) {
            e.preventDefault()
            if (rawText.length > 0) refuseNonDigit(true)
            return
          }
          e.preventDefault()
          if (digits.length >= size) {
            commit(
              digits,
              size,
              Array.from({ length: size }, (_, i) => i)
            )
            return
          }
          const start = e.currentTarget.selectionStart ?? code.length
          const end = e.currentTarget.selectionEnd ?? start
          const merged = code.slice(0, start) + digits + code.slice(end)
          const landed = Array.from({ length: Math.min(digits.length, size - start) }, (_, i) => start + i)
          commit(merged, Math.min(size, start + digits.length), landed)
        }}
      />
      {Array.from({ length: size }, (_, i) => {
        const isSelected = hasRange && i >= selStart && i < selEnd
        const isCaret = isFocused && !hasRange && i === activeIndex
        return (
          <span
            key={i}
            ref={(node) => {
              cellRefs.current[i] = node
            }}
            aria-hidden
            data-caret={isCaret}
            data-selected={isSelected || undefined}
            data-empty={!code[i] || undefined}
          >
            {code[i] && (
              <span className={edited ? 'ir-change' : undefined} key={code[i]}>
                {code[i]}
              </span>
            )}
          </span>
        )
      })}
      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
    </label>
  )
}

const TagChip = memo(function TagChip({
  tag,
  index,
  animated,
  duplicate,
  disabled,
  onRegister,
  onRemove,
}: {
  tag: string
  index: number
  animated: boolean
  duplicate: boolean
  disabled?: boolean
  onRegister: (tag: string, node: HTMLSpanElement | null) => void
  onRemove: (index: number) => void
}) {
  const setRef = useCallback(
    (node: HTMLSpanElement | null) => onRegister(tag, node),
    [onRegister, tag]
  )
  return (
    <span
      ref={setRef}
      className="ir-tag"
      data-animate={animated || undefined}
      data-duplicate={duplicate || undefined}
    >
      <span className="ir-cut">{tag}</span>
      <ActionKey disabled={disabled} aria-label={'Remove ' + tag} onClick={() => onRemove(index)}>
        <X size={13} aria-hidden />
      </ActionKey>
    </span>
  )
})

export interface TagInputProps extends ValueProps<string[]> {
  label: string
  placeholder?: string
  disabled?: boolean
  max?: number
}
export function TagInput({
  label,
  placeholder = 'Add tag',
  disabled,
  max = Infinity,
  ...props
}: TagInputProps) {
  const [tags, set] = useValue(props, [])
  const [draft, edit] = useState('')
  const [status, setStatus] = useState('')
  const [addedTags, setAddedTags] = useState<Set<string>>(() => new Set())
  const [duplicate, setDuplicate] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const tagRefs = useRef<Map<string, HTMLSpanElement>>(new Map())
  const limitAnnouncedRef = useRef(false)
  const dupAnnouncedRef = useRef<string | null>(null)
  const pendingFocus = useRef<{ removed: string; index: number } | null>(null)
  const limit = max != null && Number.isFinite(max) ? Math.max(0, Math.floor(max)) : Infinity
  const atLimit = tags.length >= limit
  const limitMessage = limit === 1 ? 'Maximum of 1 tag reached.' : `Maximum of ${limit} tags reached.`

  const removeRef = useRef<(index: number, fromButton: boolean) => void>(() => {})

  useEffect(() => {
    if (!atLimit) limitAnnouncedRef.current = false
  }, [atLimit])

  useEffect(() => {
    if (atLimit && draft) edit('')
  }, [atLimit, draft])

  useEffect(() => {
    const pending = pendingFocus.current
    if (!pending) return
    pendingFocus.current = null
    const buttons = containerRef.current?.querySelectorAll<HTMLButtonElement>('.ir-tag button:enabled')
    if (buttons && buttons[pending.index]) buttons[pending.index].focus()
    else field.current?.focus()
  }, [tags])

  function refuseLimit() {
    respond(containerRef.current, 'refuse')
    if (!limitAnnouncedRef.current) {
      limitAnnouncedRef.current = true
      setStatus(limitMessage)
    }
  }

  function add(text: string) {
    if (disabled) return
    const next = [...tags]
    const seen = new Set(tags)
    const added: string[] = []
    const duplicates: string[] = []
    const seenDup = new Set<string>()
    let hitMax = false
    for (const token of text.split(/[,\n]/)) {
      const tag = token.trim()
      if (!tag) continue
      if (seen.has(tag)) {
        if (!seenDup.has(tag)) {
          seenDup.add(tag)
          duplicates.push(tag)
        }
      } else if (next.length >= limit) {
        hitMax = true
      } else {
        seen.add(tag)
        next.push(tag)
        added.push(tag)
      }
    }
    if (added.length) {
      setAddedTags((prev) => {
        const nextSet = new Set(prev)
        for (const item of added) nextSet.add(item)
        return nextSet
      })
      set(next)
      setDuplicate(null)
      dupAnnouncedRef.current = null
      edit('')
      const parts = [`Added ${added.join(', ')}.`]
      if (duplicates.length) {
        const existingSet = new Set(tags)
        const existing = duplicates.find((d) => existingSet.has(d))
        if (existing) respond(tagRefs.current.get(existing), 'pop')
        parts.push(`${duplicates[0]} is already added.`)
      }
      if (hitMax) {
        respond(containerRef.current, 'refuse')
        limitAnnouncedRef.current = true
        parts.push(limitMessage)
      } else if (next.length >= limit && Number.isFinite(limit)) {
        limitAnnouncedRef.current = true
        parts.push(limitMessage)
      }
      setStatus(parts.join(' '))
      return
    }
    if (duplicates.length) {
      const dup = duplicates[0]
      setDuplicate(dup)
      respond(tagRefs.current.get(dup), 'pop')
      respond(field.current, 'refuse')
      if (dupAnnouncedRef.current !== dup) {
        dupAnnouncedRef.current = dup
        setStatus(`${dup} is already added.`)
      }
      return
    }
    if (hitMax) {
      refuseLimit()
      edit('')
      return
    }
    edit('')
  }

  function remove(index: number, fromButton: boolean) {
    if (disabled) return
    const target = tags[index]
    if (target === undefined) return
    if (fromButton) pendingFocus.current = { removed: target, index }
    setDuplicate(null)
    dupAnnouncedRef.current = null
    set(tags.filter((_, i) => i !== index))
    setStatus(`Removed ${target}.`)
    if (!fromButton) field.current?.focus()
  }
  removeRef.current = remove

  const registerTagRef = useCallback((tag: string, node: HTMLSpanElement | null) => {
    if (node) tagRefs.current.set(tag, node)
    else tagRefs.current.delete(tag)
  }, [])

  const handleRemoveButton = useCallback((index: number) => {
    removeRef.current(index, true)
  }, [])

  const tagKeys = useMemo(() => {
    const seen = new Set<string>()
    return tags.map((tag, i) => {
      if (!seen.has(tag)) {
        seen.add(tag)
        return tag
      }
      return tag + '-' + i
    })
  }, [tags])

  return (
    <div
      ref={containerRef}
      className="iris ir-input ir-tags"
      data-disabled={disabled || undefined}
      data-limit={atLimit || undefined}
      onPointerDownCapture={pressField}
      onClick={(e) => {
        if (e.target === e.currentTarget) field.current?.focus()
      }}
    >
      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
      {tags.map((tag, i) => (
        <TagChip
          key={tagKeys[i]}
          tag={tag}
          index={i}
          animated={addedTags.has(tag)}
          duplicate={duplicate === tag}
          disabled={disabled}
          onRegister={registerTagRef}
          onRemove={handleRemoveButton}
        />
      ))}
      <input
        ref={field}
        aria-label={label}
        placeholder={atLimit ? 'Limit reached' : placeholder}
        disabled={disabled}
        readOnly={atLimit}
        value={draft}
        onChange={(e) => {
          setDuplicate(null)
          dupAnnouncedRef.current = null
          edit(e.target.value)
        }}
        onBlur={() => {
          setDuplicate(null)
          dupAnnouncedRef.current = null
        }}
        onPaste={(e) => {
          if (atLimit) {
            e.preventDefault()
            if (e.clipboardData.getData('text').trim()) refuseLimit()
            return
          }
          const text = e.clipboardData.getData('text')
          if (/[,\n]/.test(text)) {
            e.preventDefault()
            const start = e.currentTarget.selectionStart ?? draft.length
            const end = e.currentTarget.selectionEnd ?? start
            add(draft.slice(0, start) + text + draft.slice(end))
          }
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key === 'Backspace' && !draft && tags.length && !e.altKey && !e.ctrlKey && !e.metaKey) {
            remove(tags.length - 1, false)
            return
          }
          if (atLimit) {
            if (e.ctrlKey || e.metaKey || e.altKey) return
            if (e.key === 'Enter' || e.key.length === 1) {
              e.preventDefault()
              if (!e.repeat) refuseLimit()
            }
            return
          }
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            if (!e.repeat) add(draft)
          } else if (e.key === 'Escape' && draft) {
            e.preventDefault()
            e.stopPropagation()
            setDuplicate(null)
            dupAnnouncedRef.current = null
            edit('')
          }
        }}
      />
    </div>
  )
}

const ComboboxOption = memo(function ComboboxOption({
  option,
  chosen,
  withIcon,
  onPick,
}: {
  option: Choice
  chosen: boolean
  withIcon: boolean
  onPick: (value: string) => void
}) {
  const keywords = useMemo(() => [option.label], [option.label])
  const handleSelect = useCallback(() => onPick(option.value), [onPick, option.value])
  return (
    <Command.Item
      {...pressFeedback}
      className="ir-option"
      data-chosen={chosen || undefined}
      value={option.value}
      keywords={keywords}
      disabled={option.disabled}
      onSelect={handleSelect}
    >
      <span className="ir-label">
        {(option.icon || withIcon) && (
          <span className="ir-option-icon" aria-hidden>
            {option.icon}
          </span>
        )}
        <span>{option.label}</span>
        {chosen && <span className="ir-sr">, selected</span>}
      </span>
      {chosen && (
        <span className="ir-mark" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path
              pathLength="1"
              d="m3 8 3.5 3.5L13 5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
    </Command.Item>
  )
})

const ComboboxMenu = memo(function ComboboxMenu({
  label,
  options,
  value,
  defaultValue,
  withIcon,
  inputRef,
  onPick,
}: {
  label: string
  options: readonly Choice[]
  value: string
  defaultValue?: string
  withIcon: boolean
  inputRef: RefObject<HTMLInputElement | null>
  onPick: (value: string) => void
}) {
  return (
    <Command className="ir-combo-list" label={label} defaultValue={defaultValue} loop>
      <div
        className="ir-query"
        {...pressFeedback}
        onClick={() => inputRef.current?.focus()}
      >
        <Search size={16} aria-hidden />
        <Command.Input ref={inputRef} placeholder={'Search ' + label.toLowerCase() + '…'} />
      </div>
      <Command.List label={label}>
        <Command.Empty>No matches</Command.Empty>
        {options.map((o) => (
          <ComboboxOption
            key={o.value}
            option={o}
            chosen={o.value === value}
            withIcon={withIcon}
            onPick={onPick}
          />
        ))}
      </Command.List>
    </Command>
  )
})

export interface ComboboxProps extends ChoiceProps {
  placeholder?: string
}
export function Combobox({
  label,
  options,
  disabled,
  name,
  placeholder = 'Choose…',
  ...props
}: ComboboxProps) {
  const [value, set] = useValue(props, '')
  const [open, toggle] = useState(false)
  const [session, setSession] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const setRef = useRef(set)
  setRef.current = set
  const isOpen = open && !disabled
  const { optionMap, withIcon } = useMemo(() => {
    const map = new Map<string, Choice>()
    let hasIcon = false
    for (const option of options) {
      if (!map.has(option.value)) map.set(option.value, option)
      if (option.icon) hasIcon = true
    }
    return { optionMap: map, withIcon: hasIcon }
  }, [options])
  const selected = optionMap.get(value)
  const currentKey = selected?.value ?? ''
  const [labelState, setLabelState] = useState({ prev: currentKey, changed: false })
  if (labelState.prev !== currentKey) {
    setLabelState({ prev: currentKey, changed: true })
  }

  useEffect(() => {
    if (disabled && open) toggle(false)
  }, [disabled, open])

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (disabled) return
      if (next) setSession((s) => s + 1)
      toggle(next)
    },
    [disabled]
  )

  const handlePick = useCallback((nextValue: string) => {
    setRef.current(nextValue)
    toggle(false)
  }, [])

  return (
    <>
      {name && <input type="hidden" name={name} disabled={disabled} value={value} />}
      <P.Root open={isOpen} onOpenChange={handleOpenChange}>
        <P.Trigger asChild>
          <button
            {...pressFeedback}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            className="iris ir-input ir-select ir-combo"
            data-disabled={disabled || undefined}
            data-changed={labelState.changed || undefined}
            aria-label={label + ': ' + (selected?.label ?? placeholder)}
            disabled={disabled}
            onKeyDown={(e) => {
              if (!disabled && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault()
                handleOpenChange(true)
              }
            }}
          >
            <span
              key={currentKey}
              className="ir-label"
              data-placeholder={!selected || undefined}
            >
              {selected?.icon}
              <span>{selected?.label ?? placeholder}</span>
            </span>
            <ChevronsUpDown size={16} aria-hidden />
          </button>
        </P.Trigger>
        <P.Portal>
          <P.Content
            className="iris ir-float ir-pop"
            aria-label={label}
            align="center"
            sideOffset={8}
            collisionPadding={16}
            onPointerDownCapture={finishEntry}
            onKeyDownCapture={finishEntry}
            onInputCapture={finishEntry}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              inputRef.current?.focus()
            }}
            onEscapeKeyDown={(event) => {
              if (event.isComposing) event.preventDefault()
            }}
            onCloseAutoFocus={preserveNewFocus}
          >
            <ComboboxMenu
              key={session}
              label={label}
              options={options}
              value={value}
              defaultValue={selected && !selected.disabled ? selected.value.trim() : undefined}
              withIcon={withIcon}
              inputRef={inputRef}
              onPick={handlePick}
            />
          </P.Content>
        </P.Portal>
      </P.Root>
    </>
  )
}

const invalidShortcutKeys = new Set([
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Fn',
  'FnLock',
  'Unidentified',
  'Process',
  'Pause',
  'ContextMenu',
  'OS',
])

function formatKey(e: KeyboardEvent<HTMLButtonElement>) {
  if (e.key === ' ') return 'Space'
  if (e.altKey && /^Key([A-Z])$/.test(e.code)) return e.code.slice(3)
  if (e.altKey && /^Digit([0-9])$/.test(e.code)) return e.code.slice(5)
  return e.key.length === 1 ? e.key.toUpperCase() : e.key
}

export interface ShortcutRecorderProps extends ValueProps<string> {
  label: string
  disabled?: boolean
}
export function ShortcutRecorder({ label, disabled, ...props }: ShortcutRecorderProps) {
  const [keys, set] = useValue(props, '')
  const [record, arm] = useState(false)
  const [changed, markChanged] = useState(false)
  const [status, setStatus] = useState('')
  const [invalidHint, setInvalidHint] = useState('')
  const [captureTick, setCaptureTick] = useState(0)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const keysRef = useRef<HTMLSpanElement>(null)
  const refusedRef = useRef(false)
  const active = record && !disabled
  const tokens = keys.trim().split(/\s+/).filter(Boolean)

  useEffect(() => {
    if (disabled && record) {
      arm(false)
      setInvalidHint('')
      refusedRef.current = false
    }
  }, [disabled, record])

  useEffect(() => {
    if (captureTick === 0) return
    respond(buttonRef.current, 'glow')
    respond(keysRef.current, 'pop')
  }, [captureTick])

  function toggleRecord(next: boolean) {
    markChanged(true)
    arm(next)
    setInvalidHint('')
    refusedRef.current = false
    setStatus(
      next
        ? 'Recording shortcut. Press a combination, Escape to cancel, or Delete to clear.'
        : 'Recording cancelled.'
    )
  }

  function capture(e: KeyboardEvent<HTMLButtonElement>) {
    if (!active || e.key === 'Tab' || e.nativeEvent.isComposing || e.keyCode === 229) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat || ['Shift', 'Meta', 'Control', 'Alt', 'AltGraph', 'Dead'].includes(e.key)) return
    markChanged(true)
    if (e.key === 'Escape') {
      arm(false)
      setInvalidHint('')
      refusedRef.current = false
      setStatus('Recording cancelled.')
      return
    }
    const unmodified = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey
    if (unmodified && (e.key === 'Backspace' || e.key === 'Delete')) {
      set('')
      arm(false)
      setInvalidHint('')
      refusedRef.current = false
      setStatus('Shortcut cleared.')
      return
    }
    const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(e.key)
    if (invalidShortcutKeys.has(e.key) || (unmodified && !isFunctionKey)) {
      const message = invalidShortcutKeys.has(e.key)
        ? 'That key cannot be used as a shortcut.'
        : 'Include a modifier key (⌘, Ctrl, Alt or Shift).'
      respond(buttonRef.current, 'refuse')
      setInvalidHint(message)
      if (!refusedRef.current) {
        refusedRef.current = true
        setStatus(message)
      }
      return
    }
    const combo = [
      e.metaKey && '⌘',
      e.ctrlKey && 'Ctrl',
      e.altKey && 'Alt',
      e.shiftKey && 'Shift',
      formatKey(e),
    ]
      .filter(Boolean)
      .join(' ')
    setInvalidHint('')
    refusedRef.current = false
    set(combo)
    arm(false)
    setCaptureTick((n) => n + 1)
    setStatus(`Shortcut set to ${combo}.`)
  }

  return (
    <div className="iris ir-stack ir-shortcut" data-disabled={disabled || undefined}>
      <Button
        ref={buttonRef}
        className="ir-shortcut-btn"
        disabled={disabled}
        aria-pressed={active}
        onClick={(e) => {
          e.currentTarget.focus()
          toggleRecord(!active)
        }}
        onBlur={() => {
          if (active) {
            arm(false)
            setInvalidHint('')
            refusedRef.current = false
            setStatus('Recording cancelled.')
          }
        }}
        onKeyDown={capture}
      >
        <span className="ir-sr">{label} </span>
        <Keyboard size={17} aria-hidden />
        <span
          ref={keysRef}
          key={active ? 'recording' : tokens.join(' ') || 'empty'}
          className={'ir-shortcut-keys' + (changed ? ' ir-change' : '')}
        >
          {active
            ? 'Press shortcut…'
            : tokens.length > 0
              ? tokens.map((key, i) => (
                  <kbd key={i} className="ir-key">
                    {i > 0 && <span className="ir-sr"> </span>}
                    {key}
                  </kbd>
                ))
              : 'Record shortcut'}
        </span>
      </Button>
      <span className="ir-hint" data-invalid={(active && !!invalidHint) || undefined}>
        {active ? invalidHint || 'Esc to cancel · Delete to clear' : label}
      </span>
      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
    </div>
  )
}
