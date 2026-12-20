import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CompositionEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import * as P from 'radix-ui/popover'
import AtSign from 'lucide-react/icons/at-sign'
import CircleAlert from 'lucide-react/icons/circle-alert'
import Hash from 'lucide-react/icons/hash'
import { pressFeedback } from './press'
import { respond } from './respond'
import { useValue, type ControlSize, type ValueProps } from './shared'

export interface MentionOption {
  id: string
  label: string
  /** Token inserted after the trigger character. Defaults to `label`. */
  value?: string
  /** Trigger prefix character this option belongs to. Defaults to `'@'`. */
  trigger?: string
  detail?: string
  icon?: ReactNode
  disabled?: boolean
}

export interface MentionSelection {
  option: MentionOption
  trigger: string
  start: number
  end: number
}

export interface MentionInputProps extends ValueProps<string> {
  label: string
  options: readonly MentionOption[]
  triggers?: readonly string[]
  onMentionSelect?: (selection: MentionSelection) => void
  multiline?: boolean
  rows?: number
  size?: ControlSize
  placeholder?: string
  hint?: string
  error?: string
  id?: string
  name?: string
  disabled?: boolean
  readOnly?: boolean
  className?: string
}

interface ActiveTrigger {
  trigger: string
  start: number
  end: number
  query: string
}

interface HighlightSegment {
  text: string
  mention: boolean
}

const START_BOUNDARY = /[\s(\[{"'`]/
const END_BOUNDARY = /[\s,.;:!?)\]}"']/

function optionToken(option: MentionOption): string {
  return option.value ?? option.label
}

function optionTrigger(option: MentionOption): string {
  return option.trigger ?? '@'
}

function detectTrigger(
  text: string,
  caret: number,
  triggerSet: ReadonlySet<string>,
  options: readonly MentionOption[]
): { active: ActiveTrigger; matches: MentionOption[] } | null {
  if (caret <= 0 || caret > text.length) return null
  const limit = Math.max(0, caret - 48)
  for (let i = caret - 1; i >= limit; i--) {
    const ch = text[i]
    if (ch === '\n' || ch === '\r') return null
    if (!triggerSet.has(ch)) continue
    if (i > 0 && !START_BOUNDARY.test(text[i - 1])) return null
    const query = text.slice(i + 1, caret)
    const lowered = query.trim().toLowerCase()
    const scoped = options.filter((o) => optionTrigger(o) === ch)
    const matches = lowered
      ? scoped.filter((o) => {
          const token = optionToken(o).toLowerCase()
          const lbl = o.label.toLowerCase()
          const detail = (o.detail ?? '').toLowerCase()
          return lbl.includes(lowered) || token.includes(lowered) || detail.includes(lowered)
        })
      : scoped
    if (/\s/.test(query) && matches.length === 0) return null
    return {
      active: { trigger: ch, start: i, end: caret, query },
      matches,
    }
  }
  return null
}

function splitMentions(text: string, tokens: readonly string[]): HighlightSegment[] {
  if (!text || tokens.length === 0) return [{ text, mention: false }]
  const segments: HighlightSegment[] = []
  let cursor = 0
  let plainStart = 0

  while (cursor < text.length) {
    let matched: string | null = null
    const validStart = cursor === 0 || START_BOUNDARY.test(text[cursor - 1])
    if (validStart) {
      for (const token of tokens) {
        if (text.startsWith(token, cursor)) {
          const afterIndex = cursor + token.length
          if (afterIndex === text.length || END_BOUNDARY.test(text[afterIndex])) {
            matched = token
            break
          }
        }
      }
    }
    if (matched) {
      if (cursor > plainStart) {
        segments.push({ text: text.slice(plainStart, cursor), mention: false })
      }
      segments.push({ text: matched, mention: true })
      cursor += matched.length
      plainStart = cursor
    } else {
      cursor += 1
    }
  }
  if (plainStart < text.length) {
    segments.push({ text: text.slice(plainStart), mention: false })
  }
  return segments
}

export function MentionInput({
  label,
  options,
  triggers,
  onMentionSelect,
  multiline = false,
  rows = 3,
  size = 'medium',
  placeholder,
  hint,
  error,
  id: givenId,
  name,
  disabled,
  readOnly,
  className = '',
  ...props
}: MentionInputProps) {
  const fallbackId = useId()
  const id = givenId ?? fallbackId
  const listboxId = id + '-listbox'
  const noteId = id + '-note'

  const [text, setText] = useValue(props, '')
  const [caret, setCaret] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [insertedTokens, setInsertedTokens] = useState<string[]>([])
  const [status, setStatus] = useState('')

  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const areaRef = useRef<HTMLTextAreaElement | null>(null)
  const mirrorRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const composingRef = useRef(false)
  const pendingCaretRef = useRef<number | null>(null)
  const prevErrorRef = useRef(error)

  const triggerSet = useMemo(() => {
    const set = new Set<string>()
    if (triggers && triggers.length > 0) {
      for (const ch of triggers) {
        if (ch.length === 1) set.add(ch)
      }
    } else {
      for (const option of options) {
        const ch = optionTrigger(option)
        if (ch.length === 1) set.add(ch)
      }
    }
    if (set.size === 0) set.add('@')
    return set
  }, [triggers, options])

  const highlightTokens = useMemo(() => {
    const unique = new Set<string>(insertedTokens)
    for (const option of options) {
      const token = optionToken(option)
      if (token) unique.add(optionTrigger(option) + token)
    }
    return [...unique].sort((a, b) => b.length - a.length)
  }, [options, insertedTokens])

  const segments = useMemo(() => splitMentions(text, highlightTokens), [text, highlightTokens])

  const detected = useMemo(() => {
    if (!focused || disabled || readOnly || caret === null) return null
    return detectTrigger(text, caret, triggerSet, options)
  }, [focused, disabled, readOnly, caret, text, triggerSet, options])

  const isOpen = Boolean(detected && detected.active.start !== dismissedAt)
  const matches = detected?.matches ?? []

  // Keep activeIndex pointing to an enabled item whenever matches change.
  useEffect(() => {
    if (!isOpen) return
    const firstEnabled = matches.findIndex((o) => !o.disabled)
    setActiveIndex(firstEnabled >= 0 ? firstEnabled : -1)
  }, [isOpen, detected?.active.trigger, detected?.active.query, matches.length])

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = error
    if (!hadError && error && !disabled) respond(boxRef.current, 'refuse')
  }, [error, disabled])

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return
    const item = listRef.current?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`)
    item?.scrollIntoView({ block: 'nearest' })
  }, [isOpen, activeIndex])

  function getFieldEl(): HTMLInputElement | HTMLTextAreaElement | null {
    return multiline ? areaRef.current : inputRef.current
  }

  function syncScroll() {
    const el = getFieldEl()
    const mirror = mirrorRef.current
    if (!el || !mirror) return
    if (multiline && el.clientWidth > 0) {
      mirror.style.width = `${el.clientWidth}px`
    } else {
      mirror.style.width = ''
    }
    mirror.scrollTop = el.scrollTop
    mirror.scrollLeft = el.scrollLeft
  }

  useEffect(() => {
    const el = getFieldEl()
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => syncScroll())
    observer.observe(el)
    return () => observer.disconnect()
  }, [multiline])

  useLayoutEffect(() => {
    const pos = pendingCaretRef.current
    const el = getFieldEl()
    if (pos !== null && el) {
      pendingCaretRef.current = null
      el.focus()
      el.setSelectionRange(pos, pos)
      setCaret(pos)
    }
    syncScroll()
  }, [text, multiline])

  function syncCaretFromElement(el: HTMLInputElement | HTMLTextAreaElement) {
    const start = el.selectionStart
    const end = el.selectionEnd
    if (start !== null && start === end) {
      setCaret(start)
    } else {
      setCaret(null)
    }
    syncScroll()
  }

  function moveActive(direction: 1 | -1) {
    if (matches.length === 0) return
    let idx = activeIndex
    for (let step = 0; step < matches.length; step++) {
      idx = (idx + direction + matches.length) % matches.length
      if (!matches[idx].disabled) {
        setActiveIndex(idx)
        return
      }
    }
  }

  function selectOption(option: MentionOption) {
    if (!detected || option.disabled || disabled || readOnly) return
    const { trigger, start, end } = detected.active
    const token = optionToken(option)
    const inserted = `${trigger}${token} `
    const nextValue = text.slice(0, start) + inserted + text.slice(end)
    const nextCaret = start + inserted.length

    setInsertedTokens((prev) => {
      const full = trigger + token
      return prev.includes(full) ? prev : [...prev, full]
    })
    setDismissedAt(null)
    pendingCaretRef.current = nextCaret
    setText(nextValue)
    onMentionSelect?.({
      option,
      trigger,
      start,
      end: start + trigger.length + token.length,
    })
    respond(boxRef.current, 'glow')
    setStatus(`Inserted ${option.label}.`)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || composingRef.current || event.keyCode === 229) return
    if (!isOpen) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveActive(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(-1)
      return
    }
    if ((event.key === 'Enter' || event.key === 'Tab') && activeIndex >= 0 && matches[activeIndex] && !matches[activeIndex].disabled) {
      event.preventDefault()
      selectOption(matches[activeIndex])
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (detected) setDismissedAt(detected.active.start)
    }
  }

  const activeOption = isOpen && activeIndex >= 0 ? matches[activeIndex] : undefined
  const activeOptionId = activeOption ? `${id}-opt-${activeIndex}` : undefined
  const note = error || hint
  const currentTrigger = detected?.active.trigger ?? '@'

  const sharedInputProps = {
    id,
    name,
    role: multiline ? undefined : ('combobox' as const),
    'aria-autocomplete': 'list' as const,
    'aria-expanded': multiline ? undefined : isOpen,
    'aria-controls': isOpen ? listboxId : undefined,
    'aria-activedescendant': multiline ? undefined : activeOptionId,
    'aria-invalid': !!error || undefined,
    'aria-describedby': note ? noteId : undefined,
    placeholder,
    disabled,
    readOnly,
    value: text,
    autoComplete: 'off',
    onFocus: (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFocused(true)
      syncCaretFromElement(event.currentTarget)
    },
    onBlur: () => {
      setFocused(false)
      setDismissedAt(null)
    },
    onCompositionStart: () => {
      composingRef.current = true
    },
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      composingRef.current = false
      syncCaretFromElement(event.currentTarget)
    },
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const next = event.currentTarget.value
      setDismissedAt(null)
      setText(next)
      syncCaretFromElement(event.currentTarget)
    },
    onSelect: (event: SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      syncCaretFromElement(event.currentTarget)
    },
    onClick: (event: MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      syncCaretFromElement(event.currentTarget)
    },
    onKeyUp: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key !== 'Escape') syncCaretFromElement(event.currentTarget)
    },
    onScroll: syncScroll,
    onKeyDown: handleKeyDown,
  }

  return (
    <div
      className={'iris ir-field ir-mention-input' + (className ? ' ' + className : '')}
      data-multiline={multiline || undefined}
      data-size={size}
      data-disabled={disabled || undefined}
    >
      <label htmlFor={id} className="ir-mention-input-label">
        {label}
      </label>

      <P.Root
        open={isOpen}
        modal={false}
        onOpenChange={(next) => {
          if (!next && detected) setDismissedAt(detected.active.start)
        }}
      >
        <P.Anchor asChild>
          <div
            ref={boxRef}
            className="ir-mention-input-box"
            data-multiline={multiline || undefined}
            data-size={size}
            data-error={!!error || undefined}
            data-disabled={disabled || undefined}
            data-open={isOpen || undefined}
            onClick={(event) => {
              if (disabled) return
              if (event.target instanceof Element && event.target.closest('input, textarea')) return
              getFieldEl()?.focus()
            }}
          >
            <div className="ir-mention-input-stage">
              <div
                ref={mirrorRef}
                className="ir-mention-input-mirror"
                data-multiline={multiline || undefined}
                aria-hidden="true"
              >
                {segments.map((seg, i) =>
                  seg.mention ? (
                    <mark key={i} className="ir-mention-input-mark">
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={i}>{seg.text}</span>
                  )
                )}
                {multiline && text.endsWith('\n') ? '\u200b' : null}
              </div>

              {multiline ? (
                <textarea
                  ref={areaRef}
                  rows={rows}
                  className="ir-mention-input-control ir-mention-input-textarea"
                  {...sharedInputProps}
                />
              ) : (
                <input
                  ref={inputRef}
                  type="text"
                  className="ir-mention-input-control ir-mention-input-single"
                  {...sharedInputProps}
                />
              )}
            </div>
          </div>
        </P.Anchor>

        <P.Portal>
          <P.Content
            className="iris ir-float ir-mention-input-popover"
            align="start"
            sideOffset={8}
            collisionPadding={16}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onPointerDownOutside={(event) => {
              if (boxRef.current?.contains(event.target as Node)) event.preventDefault()
            }}
            onInteractOutside={(event) => {
              if (boxRef.current?.contains(event.target as Node)) event.preventDefault()
            }}
          >
            <div className="ir-mention-input-pop-head" aria-hidden>
              <span className="ir-mention-input-pop-trigger">
                {currentTrigger === '@' ? (
                  <AtSign size={13} />
                ) : currentTrigger === '#' ? (
                  <Hash size={13} />
                ) : (
                  <span>{currentTrigger}</span>
                )}
                <span>{detected?.active.query ? `${currentTrigger}${detected.active.query}` : 'Suggestions'}</span>
              </span>
              <span className="ir-mention-input-pop-keys">
                <kbd className="ir-key">↑↓</kbd>
                <kbd className="ir-key">↵</kbd>
              </span>
            </div>

            <div
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={`${label} suggestions`}
              className="ir-mention-input-list"
            >
              {matches.length === 0 ? (
                <div className="ir-mention-input-empty">No matches</div>
              ) : (
                matches.map((option, index) => {
                  const highlighted = index === activeIndex
                  const token = optionToken(option)
                  const trig = optionTrigger(option)
                  return (
                    <div
                      key={option.id}
                      id={`${id}-opt-${index}`}
                      role="option"
                      data-option-index={index}
                      aria-selected={highlighted}
                      aria-disabled={option.disabled || undefined}
                      data-highlighted={highlighted ? '' : undefined}
                      data-disabled={option.disabled ? 'true' : undefined}
                      className="ir-option ir-mention-input-option"
                      {...(option.disabled ? {} : pressFeedback)}
                      onMouseEnter={() => {
                        if (!option.disabled) setActiveIndex(index)
                      }}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectOption(option)}
                    >
                      {option.icon && (
                        <span className="ir-option-icon" aria-hidden>
                          {option.icon}
                        </span>
                      )}
                      <span className="ir-mention-input-option-main">
                        <span className="ir-cut ir-mention-input-option-label">{option.label}</span>
                        {option.detail && (
                          <span className="ir-cut ir-mention-input-option-detail">{option.detail}</span>
                        )}
                      </span>
                      <span className="ir-mention-input-option-token">
                        {trig}
                        {token}
                      </span>
                    </div>
                  )
                })
              )}
            </div>
          </P.Content>
        </P.Portal>
      </P.Root>

      {note && (
        <span
          id={noteId}
          className="ir-hint ir-mention-input-note"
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
