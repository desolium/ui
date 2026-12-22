import { pressFeedback } from './press'
import { respond } from './respond'
import { acceptsFile, countFiles, fileExtension, fileKey, fileSize, hasFiles } from './files'
import {
  forwardRef,
  memo,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import * as Base from 'radix-ui/select'
import ArrowUpFromLine from 'lucide-react/icons/arrow-up-from-line'
import ChevronsUpDown from 'lucide-react/icons/chevrons-up-down'
import CircleAlert from 'lucide-react/icons/circle-alert'
import FileText from 'lucide-react/icons/file-text'
import Search from 'lucide-react/icons/search'
import X from 'lucide-react/icons/x'
import type { Choice, ChoiceProps } from './controls'
import type { ControlSize } from './shared'

const INSERT_TYPES = new Set([
  'insertText',
  'insertFromPaste',
  'insertFromDrop',
  'insertReplacementText',
  'insertFromYank',
  'insertFromPasteAsQuotation',
])

// Let the field padding and static adornments focus the input without stealing interactive clicks.
function focusInput(event: MouseEvent<HTMLDivElement>) {
  if (event.target instanceof Element && event.target.closest('button, a, input, [tabindex]')) return
  event.currentTarget.querySelector<HTMLInputElement>(':scope > input')?.focus()
}

function pressInput(event: PointerEvent<HTMLDivElement>) {
  if (event.target instanceof Element && event.target.closest('button, a')) return
  pressFeedback.onPointerDownCapture(event)
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  label: string
  hint?: string
  error?: string
  prefix?: ReactNode
  suffix?: ReactNode
}
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    label,
    hint,
    error,
    prefix,
    suffix,
    id: given,
    maxLength,
    onChange,
    onKeyDown,
    onKeyUp,
    onPaste,
    onBlur,
    onCompositionStart,
    onCompositionEnd,
    ...input
  },
  ref
) {
  const fallback = useId()
  const id = given ?? fallback
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const composingRef = useRef(false)
  const repeatingRef = useRef(false)
  const pasteLenRef = useRef<number | null>(null)
  const announcedRef = useRef(false)
  const prevErrorRef = useRef(error)

  const limit =
    maxLength != null && Number.isFinite(maxLength) && maxLength >= 0 ? Math.floor(maxLength) : undefined
  const [uncontrolledAtLimit, setUncontrolledAtLimit] = useState(
    () => limit != null && (input.defaultValue != null ? String(input.defaultValue).length : 0) >= limit
  )
  const atLimit =
    limit != null &&
    (input.value !== undefined ? String(input.value).length >= limit : uncontrolledAtLimit)
  const wasAtLimitRef = useRef(atLimit)
  const [limitNotice, setLimitNotice] = useState('')

  function setInputRef(node: HTMLInputElement | null) {
    inputRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = error
    if (!hadError && error && !input.disabled) respond(wrapperRef.current, 'refuse')
  }, [error, input.disabled])

  useEffect(() => {
    const wasAtLimit = wasAtLimitRef.current
    wasAtLimitRef.current = atLimit
    if (wasAtLimit && !atLimit) {
      announcedRef.current = false
      setLimitNotice('')
    }
  }, [atLimit])

  useEffect(() => {
    announcedRef.current = false
    setLimitNotice('')
    if (input.value === undefined) {
      const currentLen = inputRef.current?.value.length ?? 0
      setUncontrolledAtLimit(limit != null && currentLen >= limit)
    }
  }, [limit])

  useEffect(() => {
    const el = inputRef.current
    if (!el || limit == null) return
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
      respond(wrapperRef.current, 'refuse')
      respond(wrapperRef.current, 'glow')
      const suffixEl = el.nextElementSibling
      if (suffixEl && !suffixEl.matches('button, .ir-action')) respond(suffixEl, 'pop')
      if (!announcedRef.current) {
        announcedRef.current = true
        setLimitNotice(cap === 1 ? '1 character limit reached' : `${cap} character limit reached`)
      }
    }
    el.addEventListener('beforeinput', onBeforeInput)
    return () => el.removeEventListener('beforeinput', onBeforeInput)
  }, [limit])

  const note = error || hint
  const description = [input['aria-describedby'], note && id + '-note'].filter(Boolean).join(' ')
  return (
    <div className="iris ir-field">
      <label htmlFor={id}>{label}</label>
      <div
        ref={wrapperRef}
        className="ir-input"
        data-error={!!error}
        data-limit={atLimit || undefined}
        data-disabled={input.disabled || undefined}
        onPointerDownCapture={pressInput}
        onClick={focusInput}
      >
        {prefix}
        <input
          {...input}
          id={id}
          ref={setInputRef}
          maxLength={maxLength}
          aria-invalid={!!error || input['aria-invalid']}
          aria-describedby={description || undefined}
          onChange={(e) => {
            if (limit != null) {
              const len = e.currentTarget.value.length
              if (input.value === undefined) setUncontrolledAtLimit(len >= limit)
              if (len < limit && announcedRef.current) {
                announcedRef.current = false
                setLimitNotice('')
              }
            }
            onChange?.(e)
          }}
          onKeyDown={(e) => {
            repeatingRef.current = e.repeat
            onKeyDown?.(e)
          }}
          onKeyUp={(e) => {
            repeatingRef.current = false
            onKeyUp?.(e)
          }}
          onPaste={(e) => {
            if (limit != null) {
              pasteLenRef.current = e.clipboardData.getData('text').replace(/[\r\n]/g, '').length
              queueMicrotask(() => {
                pasteLenRef.current = null
              })
            }
            onPaste?.(e)
          }}
          onBlur={(e) => {
            repeatingRef.current = false
            composingRef.current = false
            if (announcedRef.current) {
              announcedRef.current = false
              setLimitNotice('')
            }
            onBlur?.(e)
          }}
          onCompositionStart={(e) => {
            composingRef.current = true
            onCompositionStart?.(e)
          }}
          onCompositionEnd={(e) => {
            composingRef.current = false
            onCompositionEnd?.(e)
          }}
        />
        {suffix}
      </div>
      {note && (
        <span id={id + '-note'} className="ir-hint" aria-live="polite">
          {error && <CircleAlert size={14} aria-hidden />}
          <span>{note}</span>
        </span>
      )}
      {limit != null && (
        <span className="ir-sr" role="status" aria-atomic="true">
          {limitNotice}
        </span>
      )}
    </div>
  )
})

export interface SearchFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'type' | 'value' | 'defaultValue' | 'onChange'
> {
  label: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  shortcut?: string
  size?: ControlSize
}
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  {
    label,
    value,
    defaultValue = '',
    onValueChange,
    shortcut,
    placeholder,
    onKeyDown,
    onBlur,
    onCompositionStart,
    onCompositionEnd,
    size = 'medium',
    ...props
  },
  ref
) {
  const [draft, setDraft] = useState(defaultValue)
  const [cleared, setCleared] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const icon = useRef<SVGSVGElement>(null)
  const composingRef = useRef(false)
  useImperativeHandle(ref, () => field.current!, [])
  const text = value ?? draft
  const canClear = !!text && !props.readOnly && !props.disabled

  useEffect(() => {
    if (text && cleared) setCleared('')
  }, [text, cleared])

  function update(next: string) {
    if (next && cleared) setCleared('')
    if (value === undefined) setDraft(next)
    onValueChange?.(next)
  }

  function clear() {
    update('')
    respond(icon.current, 'pop')
    setCleared('Search cleared')
  }

  return (
    <div
      className="iris ir-input ir-search"
      data-size={size}
      data-disabled={props.disabled || undefined}
      onPointerDownCapture={pressInput}
      onClick={focusInput}
    >
      <Search ref={icon} size={size === 'small' ? 15 : 16} aria-hidden />
      <input
        {...props}
        type="search"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={text}
        ref={field}
        onChange={(e) => update(e.currentTarget.value)}
        onCompositionStart={(e) => {
          composingRef.current = true
          onCompositionStart?.(e)
        }}
        onCompositionEnd={(e) => {
          composingRef.current = false
          onCompositionEnd?.(e)
        }}
        onBlur={(e) => {
          composingRef.current = false
          onBlur?.(e)
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (
            e.key === 'Escape' &&
            canClear &&
            !e.defaultPrevented &&
            !e.nativeEvent.isComposing &&
            !composingRef.current &&
            e.keyCode !== 229
          ) {
            e.preventDefault()
            e.stopPropagation()
            clear()
          }
        }}
      />
      {canClear ? (
        <button
          {...pressFeedback}
          className="ir-close"
          type="button"
          aria-label="Clear search"
          onClick={() => {
            clear()
            field.current?.focus()
          }}
        >
          <X size={15} />
        </button>
      ) : shortcut && !text ? (
        <kbd className="ir-key" aria-hidden>
          {shortcut}
        </kbd>
      ) : null}
      <span className="ir-sr" role="status" aria-atomic="true">
        {cleared}
      </span>
    </div>
  )
})

export interface SelectProps extends ChoiceProps {
  placeholder?: string
  size?: ControlSize
  /** Hug the current value instead of filling the parent. */
  fit?: boolean
}
function OptionLabel({ option, reserveIcon }: { option: Choice; reserveIcon?: boolean }) {
  return (
    <span className="ir-label">
      {(option.icon || reserveIcon) && (
        <span className="ir-option-icon" aria-hidden>
          {option.icon}
        </span>
      )}
      <span>{option.label}</span>
    </span>
  )
}
const SelectOptions = memo(function SelectOptions({
  options,
  withIcon,
}: {
  options: readonly Choice[]
  withIcon: boolean
}) {
  return (
    <Base.Viewport>
      {options.map((o) => (
        <Base.Item
          {...pressFeedback}
          key={o.value}
          value={o.value}
          textValue={o.label}
          disabled={o.disabled}
          className="ir-option"
        >
          <Base.ItemText>
            <OptionLabel option={o} reserveIcon={withIcon} />
          </Base.ItemText>
          <Base.ItemIndicator className="ir-mark">
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                pathLength="1"
                d="m3 8 3.5 3.5L13 5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Base.ItemIndicator>
        </Base.Item>
      ))}
    </Base.Viewport>
  )
})

export function Select({
  label,
  options,
  placeholder = 'Select…',
  value,
  defaultValue,
  onValueChange,
  size = 'medium',
  fit,
  ...props
}: SelectProps) {
  const [local, setLocal] = useState(defaultValue ?? '')
  const current = value ?? local
  const [labelState, setLabelState] = useState({ prev: current, changed: false })
  if (labelState.prev !== current) {
    setLabelState({ prev: current, changed: true })
  }
  const { optionMap, withIcon } = useMemo(() => {
    const map = new Map<string, Choice>()
    let hasIcon = false
    for (const option of options) {
      if (!map.has(option.value)) map.set(option.value, option)
      if (option.icon) hasIcon = true
    }
    return { optionMap: map, withIcon: hasIcon }
  }, [options])
  const selected = optionMap.get(current)
  return (
    <Base.Root
      {...props}
      value={current}
      onValueChange={(next) => {
        if (value === undefined) setLocal(next)
        onValueChange?.(next)
      }}
    >
      <Base.Trigger
        {...pressFeedback}
        aria-label={label + ': ' + (selected?.label ?? placeholder)}
        className="iris ir-input ir-select"
        data-size={size}
        data-fit={fit || undefined}
        data-changed={labelState.changed || undefined}
      >
        {/* Keep the value mounted while Radix moves the list into and out of the portal. */}
        <Base.Value placeholder={placeholder}>
          {selected && <OptionLabel key={current} option={selected} />}
        </Base.Value>
        <Base.Icon asChild>
          <ChevronsUpDown size={size === 'small' ? 14 : 16} aria-hidden />
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal>
        <Base.Content
          className="iris ir-float ir-options"
          aria-label={label}
          data-fit={fit || undefined}
          position="popper"
          sideOffset={8}
          collisionPadding={16}
          onKeyDownCapture={(event) => {
            event.currentTarget.dataset.interacting = ''
          }}
          onPointerDownCapture={(event) => {
            event.currentTarget.dataset.interacting = ''
          }}
        >
          <SelectOptions options={options} withIcon={withIcon} />
        </Base.Content>
      </Base.Portal>
    </Base.Root>
  )
}

export interface FileUploadProps {
  label: string
  accept?: string
  maxBytes?: number
  onFileChange?: (file: File | null) => void
  multiple?: boolean
  maxFiles?: number
  onFilesChange?: (files: File[]) => void
  disabled?: boolean
}
export function FileUpload({
  label,
  accept,
  maxBytes,
  onFileChange,
  multiple,
  maxFiles,
  onFilesChange,
  disabled,
}: FileUploadProps) {
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [changed, setChanged] = useState(false)
  const uploadRef = useRef<HTMLDivElement>(null)
  const sheetsRef = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const dragRef = useRef(false)
  const field = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const message = useId()
  const byteLimit = maxBytes != null && Number.isFinite(maxBytes) && maxBytes >= 0 ? maxBytes : undefined
  const limit = multiple && maxFiles !== undefined && Number.isFinite(maxFiles) && maxFiles > 0 ? Math.floor(maxFiles) : Infinity

  useEffect(() => {
    if (disabled && dragRef.current) {
      dragRef.current = false
      setDrag(false)
    }
  }, [disabled])

  function startDrag() {
    if (disabled || dragRef.current) return
    dragRef.current = true
    setDrag(true)
    respond(sheetsRef.current, 'pop')
  }

  function stopDrag() {
    if (!dragRef.current) return
    dragRef.current = false
    setDrag(false)
  }

  function refuse(reason: string) {
    setError(reason)
    respond(uploadRef.current, 'refuse')
  }

  function commit(next: File[]) {
    setChanged(true)
    setFiles(next)
    onFilesChange?.(next)
    if (!multiple) onFileChange?.(next[0] ?? null)
  }

  function choose(picked: readonly File[]) {
    if (disabled || !picked.length) return
    if (!multiple && picked.length > 1) return refuse('Drop one file at a time.')
    const wrongType = (file: File) => Boolean(accept && !acceptsFile(file, accept))
    const tooLarge = (file: File) => byteLimit != null && file.size > byteLimit
    const noun = multiple ? 'files' : 'a file'
    const reasons: string[] = []
    if (picked.some(wrongType)) reasons.push(`Choose ${noun} matching ${accept}.`)
    if (picked.some((file) => !wrongType(file) && tooLarge(file)))
      reasons.push(`Choose ${noun} no larger than ${fileSize(byteLimit!)}.`)
    const valid = picked.filter((file) => !wrongType(file) && !tooLarge(file))

    if (!multiple) {
      if (!valid.length) return refuse(reasons[0])
      setError('')
      respond(uploadRef.current, 'glow')
      commit(valid)
      return
    }

    // Picking a file twice keeps one copy. Valid files stay when others are refused.
    const known = new Set(files.map(fileKey))
    const fresh = valid.filter((file) => !known.has(fileKey(file)) && known.add(fileKey(file)))
    const room = Math.max(0, limit - files.length)
    if (fresh.length > room) reasons.push(`Choose up to ${countFiles(limit)}.`)
    const added = fresh.slice(0, room)
    if (added.length) commit([...files, ...added])
    if (reasons.length) {
      const skipped = picked.length - valid.length + fresh.length - added.length
      refuse((added.length ? `${countFiles(skipped)} skipped. ` : '') + reasons[0])
      return
    }
    setError('')
    if (added.length) respond(uploadRef.current, 'glow')
  }

  function remove(index: number) {
    if (disabled) return
    const next = files.filter((_, i) => i !== index)
    setError('')
    commit(next)
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button')
    // The row leaves after this event, so its neighbor is still one place away.
    const neighbor = buttons?.[index + 1] ?? buttons?.[index - 1]
    ;(neighbor ?? trigger.current)?.focus()
  }

  const file = multiple ? undefined : files[0]
  const sheetKey = file ? fileKey(file) : 'empty'
  const extension = file && fileExtension(file.name)
  const dragging = drag && !disabled
  const total = files.reduce((sum, item) => sum + item.size, 0)
  const cap = byteLimit != null ? ' · ' + fileSize(byteLimit) + (multiple ? ' max each' : ' max') : ''
  const guidance = file
    ? fileSize(file.size) + ' · Choose a replacement'
    : files.length
      ? countFiles(files.length) + (limit < Infinity ? ' of ' + limit : '') + ' · ' + fileSize(total)
      : (multiple ? 'Drop files or browse' : 'Drop a file or browse') + cap
  return (
    <div
      ref={uploadRef}
      className="iris ir-upload"
      data-drag={dragging}
      data-disabled={disabled || undefined}
      data-error={!!error}
      onDragEnter={(e) => {
        if (!disabled && hasFiles(e.dataTransfer)) startDrag()
      }}
      onDragOver={(e) => {
        if (!hasFiles(e.dataTransfer)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
        startDrag()
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) stopDrag()
      }}
      onDrop={(e) => {
        if (!hasFiles(e.dataTransfer)) return
        e.preventDefault()
        stopDrag()
        choose(Array.from(e.dataTransfer.files))
      }}
    >
      <input
        hidden
        tabIndex={-1}
        aria-hidden="true"
        ref={field}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          choose(Array.from(e.currentTarget.files ?? []))
          e.currentTarget.value = ''
        }}
      />
      <button
        {...pressFeedback}
        ref={trigger}
        className="ir-drop"
        type="button"
        disabled={disabled}
        onClick={() => field.current?.click()}
        aria-describedby={message}
      >
        <span ref={sheetsRef} className="ir-sheets" aria-hidden>
          <span key={sheetKey} className="ir-upload-sheet" data-changed={changed || undefined}>
            {file ? extension || <FileText size={18} /> : <ArrowUpFromLine size={18} />}
          </span>
        </span>
        {file && <span className="ir-sr">{label}: </span>}
        <span className="ir-file-name" key={sheetKey} title={file?.name}>
          {dragging ? (file ? 'Drop to replace' : 'Drop to attach') : (file?.name ?? label)}
        </span>
      </button>
      {file && (
        <button
          {...pressFeedback}
          disabled={disabled}
          className="ir-close"
          type="button"
          aria-label={'Remove ' + file.name}
          onClick={() => {
            setError('')
            commit([])
            trigger.current?.focus()
          }}
        >
          <X size={16} />
        </button>
      )}
      <span className="ir-file-note" id={message} role="status" aria-atomic="true">
        {error && <CircleAlert size={14} aria-hidden />}
        <span>{error || guidance}</span>
      </span>
      {multiple && files.length > 0 && (
        <ul ref={listRef} className="ir-files" aria-label={label}>
          {files.map((item, i) => (
            <li key={fileKey(item)}>
              <span className="ir-file-type" aria-hidden>
                {fileExtension(item.name) ?? <FileText size={14} />}
              </span>
              <span className="ir-cut" title={item.name}>
                {item.name}
              </span>
              <span className="ir-value">{fileSize(item.size)}</span>
              <button
                {...pressFeedback}
                type="button"
                className="ir-close"
                disabled={disabled}
                aria-label={'Remove ' + item.name}
                onClick={() => remove(i)}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
