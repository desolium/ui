import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import * as M from 'radix-ui/dropdown-menu'
import ArrowUp from 'lucide-react/icons/arrow-up'
import ChevronDown from 'lucide-react/icons/chevron-down'
import Paperclip from 'lucide-react/icons/paperclip'
import Square from 'lucide-react/icons/square'
import X from 'lucide-react/icons/x'
import { clamp, useValue, type ValueProps } from './shared'
import { pressFeedback } from './press'
import { respond } from './respond'
import { acceptsFile, countFiles, hasFiles } from './files'

export interface PromptContextItem {
  id: string
  label: string
  icon?: ReactNode
  detail?: string
}

export interface PromptModel {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

export interface PromptComposerProps extends ValueProps<string> {
  label: string
  onSubmit?: (value: string) => void
  placeholder?: string
  busy?: boolean
  onStop?: () => void
  context?: readonly PromptContextItem[]
  onContextRemove?: (id: string) => void
  onAttach?: (files: File[]) => void
  accept?: string
  models?: readonly PromptModel[]
  model?: string
  defaultModel?: string
  onModelChange?: (model: string) => void
  tools?: ReactNode
  maxRows?: number
  disabled?: boolean
}

interface DepartingText {
  id: number
  text: string
  scrollTop: number
}

const ModelMenuItems = memo(function ModelMenuItems({
  models,
  value,
  onSelect,
}: {
  models: readonly PromptModel[]
  value: string
  onSelect: (next: string) => void
}) {
  return (
    <M.RadioGroup value={value} onValueChange={onSelect}>
      {models.map((model) => (
        <M.RadioItem
          key={model.value}
          {...pressFeedback}
          className="ir-option ir-prompt-composer-option"
          value={model.value}
          textValue={model.label}
          disabled={model.disabled}
        >
          <span className="ir-prompt-composer-option-text">
            <span className="ir-cut">{model.label}</span>
            {model.description && (
              <span className="ir-cut ir-prompt-composer-option-note">{model.description}</span>
            )}
          </span>
          <M.ItemIndicator className="ir-mark">
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                pathLength="1"
                d="m3 8 3.5 3.5L13 5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </M.ItemIndicator>
        </M.RadioItem>
      ))}
    </M.RadioGroup>
  )
})

const ModelMenu = memo(function ModelMenu({
  models,
  value,
  onChange,
  onPicked,
  disabled,
}: {
  models: readonly PromptModel[]
  value: string
  onChange: (value: string) => void
  onPicked: () => void
  disabled?: boolean
}) {
  const picked = useRef(false)
  const current = models.find((model) => model.value === value)
  const [modelState, setModelState] = useState({ prev: value, changed: false })
  if (modelState.prev !== value) {
    setModelState({ prev: value, changed: true })
  }
  const handleSelect = useCallback(
    (next: string) => {
      picked.current = true
      onChange(next)
    },
    [onChange]
  )
  return (
    <M.Root modal={false} onOpenChange={(open) => open && (picked.current = false)}>
      <M.Trigger asChild>
        <button
          {...pressFeedback}
          type="button"
          className="ir-prompt-composer-tool ir-prompt-composer-model"
          aria-label={'Model: ' + (current?.label ?? 'none')}
          disabled={disabled}
        >
          <span className="ir-contact">
            <span key={value} className={modelState.changed ? 'ir-cut ir-change' : 'ir-cut'}>
              {current?.label ?? 'Model'}
            </span>
            <ChevronDown size={13} aria-hidden />
          </span>
        </button>
      </M.Trigger>
      <M.Portal>
        <M.Content
          className="iris ir-float ir-dropdown ir-prompt-composer-models"
          aria-label="Model"
          aria-labelledby={undefined}
          align="end"
          // Clears the edge of the composer, which sits 8 px below the trigger.
          sideOffset={16}
          collisionPadding={16}
          onCloseAutoFocus={(event) => {
            if (!picked.current) return
            event.preventDefault()
            onPicked()
          }}
        >
          <ModelMenuItems models={models} value={value} onSelect={handleSelect} />
        </M.Content>
      </M.Portal>
    </M.Root>
  )
})

const PromptContextChips = memo(function PromptContextChips({
  context,
  chipsRef,
  canRemove,
  disabled,
  onRemove,
}: {
  context: readonly PromptContextItem[]
  chipsRef: RefObject<HTMLDivElement | null>
  canRemove: boolean
  disabled?: boolean
  onRemove: (id: string, index: number) => void
}) {
  return (
    <div className="ir-prompt-composer-context" ref={chipsRef}>
      {context.map((item, i) => (
        <span key={item.id} className="ir-prompt-composer-chip">
          {item.icon && (
            <span className="ir-prompt-composer-chip-icon" aria-hidden>
              {item.icon}
            </span>
          )}
          <span className="ir-cut">{item.label}</span>
          {item.detail && <span className="ir-prompt-composer-chip-detail">{item.detail}</span>}
          {canRemove && (
            <button
              {...pressFeedback}
              type="button"
              className="ir-prompt-composer-chip-remove"
              aria-label={'Remove ' + item.label}
              disabled={disabled}
              onClick={() => onRemove(item.id, i)}
            >
              <X size={12} aria-hidden />
            </button>
          )}
        </span>
      ))}
    </div>
  )
})

export function PromptComposer({
  label,
  onSubmit,
  placeholder = 'Write a prompt…',
  busy = false,
  onStop,
  context,
  onContextRemove,
  onAttach,
  accept,
  models,
  model,
  defaultModel,
  onModelChange,
  tools,
  maxRows = 5,
  disabled,
  ...props
}: PromptComposerProps) {
  const [text, set] = useValue(props, '')
  const [chosenModel, setModel] = useValue(
    { value: model, defaultValue: defaultModel, onValueChange: onModelChange },
    models?.[0]?.value ?? ''
  )
  const [dropping, setDropping] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const [ghost, setGhost] = useState<DepartingText | null>(null)
  const [status, setStatus] = useState('')
  const [busyState, setBusyState] = useState({ prev: busy, changed: false })
  if (busyState.prev !== busy) {
    setBusyState({ prev: busy, changed: true })
  }
  const rowsLimit = Number.isFinite(maxRows) ? clamp(Math.floor(maxRows), 1, 20) : 5
  const composerRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const composingRef = useRef(false)
  const wasOverflowingRef = useRef(false)
  const emptyRefusedRef = useRef(false)
  const ghostIdRef = useRef(0)
  const ghostTimerRef = useRef<number | undefined>(undefined)
  const pendingFocus = useRef<{ id: string; index: number } | null>(null)
  const pickerRef = useRef<HTMLInputElement>(null)
  const shownRef = useRef<Set<string> | null>(null)
  const metricsRef = useRef<{ line: number; pad: number; width: number } | null>(null)
  const heightRef = useRef(0)
  const lastSyncedRef = useRef<{ text: string; rows: number; width: number } | null>(null)
  const setModelRef = useRef(setModel)
  setModelRef.current = setModel
  const onContextRemoveRef = useRef(onContextRemove)
  onContextRemoveRef.current = onContextRemove

  function clearGhost() {
    window.clearTimeout(ghostTimerRef.current)
    setGhost(null)
  }

  useEffect(() => () => window.clearTimeout(ghostTimerRef.current), [])

  function syncHeight(
    el: HTMLTextAreaElement | null,
    valueText: string,
    fromUserInput = false,
    forceMeasure = false
  ) {
    if (!el) return
    const width = el.clientWidth
    if (!metricsRef.current || forceMeasure || metricsRef.current.width !== width) {
      const style = getComputedStyle(el)
      const line = parseFloat(style.lineHeight) || 20
      const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
      metricsRef.current = { line, pad, width }
    }
    const { line, pad } = metricsRef.current
    const minHeight = line + pad
    const maxHeight = line * rowsLimit + pad
    let needed: number
    let resetToAuto = false
    let savedScrollTop = 0

    if (valueText === '') {
      needed = minHeight
    } else if (
      !forceMeasure &&
      heightRef.current > 0 &&
      (heightRef.current <= minHeight || el.scrollHeight > heightRef.current + 1)
    ) {
      needed = el.scrollHeight
    } else {
      savedScrollTop = el.scrollTop
      el.style.height = 'auto'
      resetToAuto = true
      needed = el.scrollHeight
    }

    const next = Math.min(maxHeight, Math.max(minHeight, needed))
    if (resetToAuto || heightRef.current !== next) {
      el.style.height = next + 'px'
      heightRef.current = next
    }
    const nextOverflow = needed > maxHeight + 1
    if (nextOverflow !== wasOverflowingRef.current || !lastSyncedRef.current) {
      el.style.overflowY = nextOverflow ? 'auto' : 'hidden'
    }
    if (resetToAuto && nextOverflow) el.scrollTop = savedScrollTop
    if (fromUserInput && nextOverflow && !wasOverflowingRef.current) {
      respond(composerRef.current, 'edgeY', 1)
    }
    wasOverflowingRef.current = nextOverflow
    lastSyncedRef.current = { text: valueText, rows: rowsLimit, width }
    setOverflowing(nextOverflow)
  }

  useEffect(() => {
    const el = fieldRef.current
    if (!el) return
    const last = lastSyncedRef.current
    if (last && last.text === text && last.rows === rowsLimit && last.width === el.clientWidth) return
    syncHeight(el, text, false, false)
  }, [text, rowsLimit])

  useEffect(() => {
    const el = fieldRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === metricsRef.current?.width) return
      syncHeight(el, el.value, false, true)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [rowsLimit])

  useEffect(() => {
    const pending = pendingFocus.current
    if (!pending) return
    if (context?.some((item) => item.id === pending.id)) return
    pendingFocus.current = null
    const buttons = chipsRef.current?.querySelectorAll<HTMLButtonElement>(
      '.ir-prompt-composer-chip-remove:enabled'
    )
    if (buttons && buttons[pending.index]) buttons[pending.index].focus()
    else fieldRef.current?.focus()
  }, [context])

  // Light up a chip the moment it arrives, never the ones that were there at the start.
  useEffect(() => {
    const ids = new Set(context?.map((item) => item.id))
    const before = shownRef.current
    shownRef.current = ids
    if (!before) return
    context?.forEach((item, i) => {
      if (!before.has(item.id)) respond(chipsRef.current?.children[i], 'glow')
    })
  }, [context])

  const canAttach = Boolean(onAttach) && !disabled

  useEffect(() => {
    if (!canAttach && dropping) setDropping(false)
  }, [canAttach, dropping])

  function attach(files: readonly File[]) {
    if (!canAttach || !files.length) return
    const valid = accept ? files.filter((file) => acceptsFile(file, accept)) : [...files]
    const skipped = files.length - valid.length
    if (valid.length) onAttach?.(valid)
    if (skipped) {
      respond(composerRef.current, 'refuse')
      setStatus(`${countFiles(skipped)} skipped. Attach files matching ${accept}.`)
    } else {
      setStatus(countFiles(valid.length) + ' attached.')
    }
    fieldRef.current?.focus()
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData.files)
    // A copied table can carry a picture of itself. Its text is what was meant.
    if (!canAttach || !files.length || e.clipboardData.types.includes('text/plain')) return
    e.preventDefault()
    attach(files)
  }

  const dropZone = onAttach && {
    onDragOver: (e: DragEvent<HTMLDivElement>) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = canAttach ? 'copy' : 'none'
      if (canAttach) setDropping(true)
    },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => {
      if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDropping(false)
    },
    onDrop: (e: DragEvent<HTMLDivElement>) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      setDropping(false)
      attach(Array.from(e.dataTransfer.files))
    },
  }

  const canSend = !disabled && !busy && text.trim().length > 0
  const actionDisabled = disabled || (busy ? !onStop : !canSend)

  function submit() {
    const trimmed = text.trim()
    if (disabled || busy) return
    if (!trimmed) {
      respond(composerRef.current, 'refuse')
      if (!emptyRefusedRef.current) {
        emptyRefusedRef.current = true
        setStatus('Write a prompt to send.')
      }
      return
    }
    const reduced =
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !!composerRef.current?.closest('[data-motion=reduced]'))
    const field = fieldRef.current
    if (!reduced && field) {
      window.clearTimeout(ghostTimerRef.current)
      ghostIdRef.current += 1
      setGhost({ id: ghostIdRef.current, text, scrollTop: field.scrollTop })
      ghostTimerRef.current = window.setTimeout(() => setGhost(null), 360)
    } else {
      clearGhost()
    }
    emptyRefusedRef.current = false
    set('')
    onSubmit?.(trimmed)
    setStatus('Prompt sent.')
    respond(submitRef.current, 'glow')
    fieldRef.current?.focus()
  }

  function handleStop() {
    if (disabled || !busy) return
    onStop?.()
    setStatus('Stopped.')
    fieldRef.current?.focus()
  }

  const removeChip = useCallback(
    (id: string, index: number) => {
      if (disabled) return
      pendingFocus.current = { id, index }
      onContextRemoveRef.current?.(id)
    },
    [disabled]
  )

  const handleModelChange = useCallback((next: string) => {
    setModelRef.current(next)
  }, [])

  const handleModelPicked = useCallback(() => {
    fieldRef.current?.focus()
  }, [])

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) return
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      if (!e.repeat) submit()
    }
  }

  function focusField(e: MouseEvent<HTMLDivElement>) {
    if (disabled) return
    if (
      e.target === e.currentTarget ||
      (e.target instanceof HTMLElement &&
        (e.target.classList.contains('ir-prompt-composer-bar') ||
          e.target.classList.contains('ir-prompt-composer-field')))
    ) {
      fieldRef.current?.focus()
    }
  }

  return (
    <div
      ref={composerRef}
      className="iris ir-prompt-composer"
      data-disabled={disabled || undefined}
      data-busy={busy || undefined}
      data-overflow={overflowing || undefined}
      data-drop={(dropping && canAttach) || undefined}
      onClick={focusField}
      {...dropZone}
    >
      {context && context.length > 0 && (
        <PromptContextChips
          context={context}
          chipsRef={chipsRef}
          canRemove={Boolean(onContextRemove)}
          disabled={disabled}
          onRemove={removeChip}
        />
      )}
      <div className="ir-prompt-composer-field">
        <textarea
          ref={fieldRef}
          className="ir-prompt-composer-input"
          aria-label={label}
          placeholder={dropping && canAttach ? 'Drop to attach' : placeholder}
          rows={1}
          disabled={disabled}
          value={text}
          data-clearing={!!ghost || undefined}
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={() => {
            composingRef.current = false
          }}
          onBlur={() => {
            composingRef.current = false
            emptyRefusedRef.current = false
          }}
          onChange={(e) => {
            if (ghost) clearGhost()
            const next = e.target.value
            if (next.trim().length > 0) emptyRefusedRef.current = false
            set(next)
            syncHeight(e.target, next, true, false)
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
        />
        {ghost && (
          <div key={ghost.id} className="ir-prompt-composer-ghost" aria-hidden onAnimationEnd={clearGhost}>
            <span
              className="ir-prompt-composer-ghost-inner"
              style={ghost.scrollTop ? { transform: `translateY(-${ghost.scrollTop}px)` } : undefined}
            >
              {ghost.text}
            </span>
          </div>
        )}
      </div>
      <div className="ir-prompt-composer-bar">
        {onAttach && (
          <>
            <input
              ref={pickerRef}
              type="file"
              hidden
              multiple
              tabIndex={-1}
              aria-hidden="true"
              accept={accept}
              disabled={disabled}
              onChange={(e) => {
                attach(Array.from(e.currentTarget.files ?? []))
                e.currentTarget.value = ''
              }}
            />
            <button
              {...pressFeedback}
              type="button"
              className="ir-prompt-composer-tool ir-prompt-composer-attach"
              aria-label="Attach files"
              title="Attach files"
              disabled={disabled}
              onClick={() => pickerRef.current?.click()}
            >
              <span className="ir-contact">
                <Paperclip size={16} aria-hidden />
              </span>
            </button>
          </>
        )}
        <div className="ir-prompt-composer-tools">{tools}</div>
        {models && models.length > 0 && (
          <ModelMenu
            models={models}
            value={chosenModel}
            onChange={handleModelChange}
            onPicked={handleModelPicked}
            disabled={disabled}
          />
        )}
        <button
          ref={submitRef}
          {...pressFeedback}
          type="button"
          className="ir-prompt-composer-submit"
          data-busy={busy || undefined}
          aria-label={busy ? 'Stop' : 'Send'}
          disabled={actionDisabled}
          onClick={busy ? handleStop : submit}
        >
          <span
            key={busy ? 'stop' : 'send'}
            className={
              busyState.changed ? 'ir-prompt-composer-submit-icon ir-change' : 'ir-prompt-composer-submit-icon'
            }
          >
            {busy ? <Square size={12} fill="currentColor" aria-hidden /> : <ArrowUp size={16} aria-hidden />}
          </span>
        </button>
      </div>
      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
    </div>
  )
}
