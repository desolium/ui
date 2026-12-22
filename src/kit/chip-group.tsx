import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import X from 'lucide-react/icons/x'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import type { ControlSize } from './shared'

export interface ChipOption {
  value: string
  label: string
  icon?: ReactNode
  count?: number
  disabled?: boolean
  removable?: boolean
}

interface ChipGroupBaseProps {
  label: string
  options: readonly ChipOption[]
  size?: ControlSize
  disabled?: boolean
  onRemove?: (value: string) => void
  onClear?: () => void
  clearLabel?: string
}

export interface ChipGroupSingleProps extends ChipGroupBaseProps {
  multiple?: false
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
}

export interface ChipGroupMultipleProps extends ChipGroupBaseProps {
  multiple: true
  value?: readonly string[]
  defaultValue?: readonly string[]
  onValueChange?: (value: string[]) => void
}

export type ChipGroupProps = ChipGroupSingleProps | ChipGroupMultipleProps

type PendingFocus =
  | { kind: 'chip'; value: string; viaPointer: boolean }
  | { kind: 'index'; index: number; viaPointer: boolean }
  | { kind: 'clear'; viaPointer: boolean }

export function ChipGroup(props: ChipGroupProps) {
  const {
    label,
    options,
    size = 'medium',
    disabled = false,
    onRemove,
    onClear,
    clearLabel = 'Clear',
  } = props

  const groupId = useId()
  const isMultiple = props.multiple === true

  const [localSingle, setLocalSingle] = useState<string | null>(() =>
    !props.multiple ? (props.defaultValue ?? null) : null
  )
  const [localMulti, setLocalMulti] = useState<string[]>(() =>
    props.multiple && props.defaultValue ? Array.from(new Set(props.defaultValue)) : []
  )
  const [rovingValue, setRovingValue] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [initialKeys] = useState(() => new Set(options.map((option) => option.value)))
  const [clearCanAnimate, setClearCanAnimate] = useState(() => {
    const initial = props.multiple
      ? (props.value ?? props.defaultValue ?? [])
      : (() => {
          const single = props.value !== undefined ? props.value : (props.defaultValue ?? null)
          return single !== null && single !== undefined ? [single] : []
        })()
    return !(Boolean(onClear) && options.some((option) => initial.includes(option.value)))
  })

  const chipRefs = useRef(new Map<string, HTMLButtonElement>())
  const itemRefs = useRef(new Map<string, HTMLSpanElement>())
  const clearRef = useRef<HTMLButtonElement>(null)
  const pendingFocusRef = useRef<PendingFocus | null>(null)
  const noticeTimerRef = useRef(0)

  useEffect(() => () => window.clearTimeout(noticeTimerRef.current), [])

  const controlledMulti = props.multiple ? props.value : undefined
  const controlledSingle = !props.multiple ? props.value : undefined

  const selectedSet = useMemo(() => {
    if (isMultiple) return new Set<string>(controlledMulti ?? localMulti)
    const single = controlledSingle !== undefined ? controlledSingle : localSingle
    return new Set<string>(single !== null && single !== undefined ? [single] : [])
  }, [isMultiple, controlledMulti, localMulti, controlledSingle, localSingle])

  const enabledOptions = useMemo(
    () => (disabled ? [] : options.filter((option) => !option.disabled)),
    [options, disabled]
  )
  const firstSelectedEnabled = enabledOptions.find((option) => selectedSet.has(option.value))
  const effectiveRoving =
    rovingValue && enabledOptions.some((option) => option.value === rovingValue)
      ? rovingValue
      : (firstSelectedEnabled?.value ?? enabledOptions[0]?.value ?? null)

  const activeCount = useMemo(
    () => options.reduce((sum, option) => (selectedSet.has(option.value) ? sum + 1 : sum), 0),
    [options, selectedSet]
  )
  const showClear = Boolean(onClear) && activeCount > 0
  if (!showClear && !clearCanAnimate) setClearCanAnimate(true)

  function announce(message: string) {
    setAnnouncement(message)
    window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setAnnouncement(''), 1400)
  }

  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending) return
    pendingFocusRef.current = null

    const focusTarget = (target: HTMLButtonElement) => {
      if (pending.viaPointer) fromPointer(target)
      target.focus()
    }

    if (pending.kind === 'chip') {
      const target = chipRefs.current.get(pending.value)
      if (target && !target.disabled) {
        setRovingValue(pending.value)
        focusTarget(target)
        return
      }
    }

    if (pending.kind === 'clear') {
      if (clearRef.current && !clearRef.current.disabled) {
        focusTarget(clearRef.current)
        return
      }
    }

    const enabled = disabled ? [] : options.filter((option) => !option.disabled)
    if (enabled.length > 0) {
      const idx =
        pending.kind === 'index'
          ? Math.min(Math.max(0, pending.index), enabled.length - 1)
          : 0
      const fallback = enabled[idx]
      setRovingValue(fallback.value)
      const target = chipRefs.current.get(fallback.value)
      if (target) focusTarget(target)
    } else if (clearRef.current && !clearRef.current.disabled) {
      focusTarget(clearRef.current)
    }
  }, [options, disabled, showClear])

  function toggleChip(option: ChipOption) {
    if (disabled || option.disabled) return
    pendingFocusRef.current = null
    setRovingValue(option.value)

    if (props.multiple) {
      const current = props.value ?? localMulti
      const exists = current.includes(option.value)
      const next = exists
        ? current.filter((item) => item !== option.value)
        : [...current, option.value]
      if (props.value === undefined) setLocalMulti(next)
      props.onValueChange?.(next)
      if (!exists) {
        respond(itemRefs.current.get(option.value) ?? chipRefs.current.get(option.value), 'glow')
      }
    } else {
      const current = props.value !== undefined ? props.value : localSingle
      const next = current === option.value ? null : option.value
      if (props.value === undefined) setLocalSingle(next)
      props.onValueChange?.(next)
      if (next !== null) {
        respond(itemRefs.current.get(option.value) ?? chipRefs.current.get(option.value), 'glow')
      }
    }
  }

  function handleRemove(option: ChipOption, viaPointer: boolean) {
    if (disabled || option.disabled || !onRemove) return
    const enabledIndex = enabledOptions.findIndex((item) => item.value === option.value)
    const remainingEnabled = enabledOptions.filter((item) => item.value !== option.value)
    const nextFocusOption =
      remainingEnabled[enabledIndex] ?? remainingEnabled[enabledIndex - 1] ?? null

    pendingFocusRef.current = nextFocusOption
      ? { kind: 'chip', value: nextFocusOption.value, viaPointer }
      : { kind: 'clear', viaPointer }

    if (props.multiple) {
      if (props.value === undefined && localMulti.includes(option.value)) {
        const next = localMulti.filter((item) => item !== option.value)
        setLocalMulti(next)
        props.onValueChange?.(next)
      }
    } else if (props.value === undefined && localSingle === option.value) {
      setLocalSingle(null)
      props.onValueChange?.(null)
    }

    onRemove(option.value)
    announce(`Removed ${option.label}.`)
  }

  function handleClear(viaPointer: boolean) {
    if (disabled) return
    const firstEnabled = enabledOptions[0]
    if (firstEnabled) {
      pendingFocusRef.current = { kind: 'chip', value: firstEnabled.value, viaPointer }
    }

    if (props.multiple) {
      const current = props.value ?? localMulti
      if (props.value === undefined) setLocalMulti([])
      if (current.length > 0) props.onValueChange?.([])
    } else {
      const current = props.value !== undefined ? props.value : localSingle
      if (props.value === undefined) setLocalSingle(null)
      if (current !== null) props.onValueChange?.(null)
    }

    onClear?.()
    announce('Cleared selection.')
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, option: ChipOption, isRemovable: boolean) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    if ((event.key === 'Backspace' || event.key === 'Delete') && isRemovable && onRemove) {
      event.preventDefault()
      handleRemove(option, false)
      return
    }

    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      return
    }

    if (enabledOptions.length < 2) return
    const currentIndex = enabledOptions.findIndex((item) => item.value === option.value)
    if (currentIndex < 0) return

    event.preventDefault()
    pendingFocusRef.current = null
    const rtl = event.currentTarget.matches(':dir(rtl)')
    const forward =
      event.key === 'ArrowDown' ||
      (event.key === 'ArrowRight' && !rtl) ||
      (event.key === 'ArrowLeft' && rtl)

    const nextOption =
      event.key === 'Home'
        ? enabledOptions[0]
        : event.key === 'End'
          ? enabledOptions[enabledOptions.length - 1]
          : enabledOptions[(currentIndex + (forward ? 1 : -1) + enabledOptions.length) % enabledOptions.length]

    setRovingValue(nextOption.value)
    chipRefs.current.get(nextOption.value)?.focus()
  }

  return (
    <div
      id={groupId}
      className="iris ir-chip-group"
      role="group"
      aria-label={label}
      data-size={size}
      data-multiple={isMultiple || undefined}
      data-disabled={disabled || undefined}
    >
      {options.map((option) => {
        const selected = selectedSet.has(option.value)
        const itemDisabled = disabled || Boolean(option.disabled)
        const isRemovable = Boolean(onRemove) && option.removable !== false
        const isRoving = !itemDisabled && option.value === effectiveRoving
        const hasCount = option.count !== undefined && Number.isFinite(option.count)

        return (
          <span
            key={option.value}
            ref={(node) => {
              if (node) itemRefs.current.set(option.value, node)
              else itemRefs.current.delete(option.value)
            }}
            className="ir-chip-group-item"
            data-selected={selected || undefined}
            data-removable={isRemovable || undefined}
            data-disabled={itemDisabled || undefined}
            data-animate={!initialKeys.has(option.value) || undefined}
          >
            <button
              ref={(node) => {
                if (node) chipRefs.current.set(option.value, node)
                else chipRefs.current.delete(option.value)
              }}
              type="button"
              {...pressFeedback}
              className="ir-chip-group-chip"
              disabled={itemDisabled}
              aria-pressed={selected}
              tabIndex={isRoving ? 0 : -1}
              onFocus={() => {
                pendingFocusRef.current = null
                if (!itemDisabled) setRovingValue(option.value)
              }}
              onClick={() => toggleChip(option)}
              onKeyDown={(event) => moveFocus(event, option, isRemovable)}
            >
              <span className="ir-contact ir-chip-group-content">
                {option.icon && (
                  <span className="ir-chip-group-icon" aria-hidden="true">
                    {option.icon}
                  </span>
                )}
                <span className="ir-chip-group-label">{option.label}</span>
                {hasCount && <span className="ir-chip-group-count">{option.count}</span>}
              </span>
            </button>
            {isRemovable && (
              <button
                type="button"
                {...pressFeedback}
                className="ir-chip-group-remove"
                disabled={itemDisabled}
                tabIndex={isRoving ? 0 : -1}
                aria-label={`Remove ${option.label}`}
                onFocus={() => {
                  pendingFocusRef.current = null
                  if (!itemDisabled) setRovingValue(option.value)
                }}
                onClick={(event) => handleRemove(option, event.detail !== 0)}
                onKeyDown={(event) => {
                  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
                    moveFocus(event, option, false)
                  }
                }}
              >
                <span className="ir-contact">
                  <X size={size === 'small' ? 12 : 13} aria-hidden="true" />
                </span>
              </button>
            )}
          </span>
        )
      })}
      {showClear && (
        <button
          ref={clearRef}
          type="button"
          {...pressFeedback}
          className="ir-chip-group-clear"
          disabled={disabled}
          data-animate={clearCanAnimate || undefined}
          onClick={(event) => handleClear(event.detail !== 0)}
        >
          <span className="ir-contact">{clearLabel}</span>
        </button>
      )}
      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </div>
  )
}
