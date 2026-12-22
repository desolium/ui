import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
  type SyntheticEvent,
} from 'react'
import * as P from 'radix-ui/popover'
import { Command } from 'cmdk'
import ChevronsUpDown from 'lucide-react/icons/chevrons-up-down'
import Search from 'lucide-react/icons/search'
import type { Choice } from './controls'
import { pressFeedback, pulse } from './press'
import { respond } from './respond'
import { ActionKey, useValue, type ValueProps } from './shared'

export interface MultiSelectProps extends ValueProps<string[]> {
  label: string
  options: readonly Choice[]
  placeholder?: string
  max?: number
  disabled?: boolean
  name?: string
}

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

const MultiSelectOption = memo(function MultiSelectOption({
  option,
  checked,
  capped,
  withIcon,
  onRegister,
  onToggle,
}: {
  option: Choice
  checked: boolean
  capped: boolean
  withIcon: boolean
  onRegister: (value: string, node: HTMLElement | null) => void
  onToggle: (value: string) => void
}) {
  const keywords = useMemo(() => [option.label], [option.label])
  const setRef = useCallback(
    (node: HTMLElement | null) => onRegister(option.value, node),
    [onRegister, option.value]
  )
  const handleSelect = useCallback(() => onToggle(option.value), [onToggle, option.value])

  return (
    <Command.Item
      ref={setRef}
      {...(capped ? {} : pressFeedback)}
      className="ir-option ir-multi-select-option"
      value={option.value}
      keywords={keywords}
      data-option={option.value}
      data-checked={checked ? 'true' : undefined}
      data-capped={capped ? 'true' : undefined}
      disabled={!!option.disabled}
      onSelect={handleSelect}
    >
      <span
        className="ir-multi-select-check"
        data-checked={checked ? 'true' : undefined}
        aria-hidden
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path
            pathLength="1"
            d="M2.25 6.25 4.75 8.75 9.75 3.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="ir-label">
        {(option.icon || withIcon) && (
          <span className="ir-option-icon" aria-hidden>
            {option.icon}
          </span>
        )}
        <span className="ir-multi-select-name">{option.label}</span>
        {checked && <span className="ir-sr">, checked</span>}
        {capped && <span className="ir-sr">, limit reached</span>}
      </span>
    </Command.Item>
  )
})

function MultiSelectPanel({
  label,
  options,
  selectedSet,
  selectedCount,
  limit,
  atMax,
  limitHit,
  withIcon,
  canClear,
  session,
  commandRef,
  inputRef,
  countRef,
  onRegisterItem,
  onToggle,
  onInputKeyDown,
  onClear,
}: {
  label: string
  options: readonly Choice[]
  selectedSet: ReadonlySet<string>
  selectedCount: number
  limit: number | undefined
  atMax: boolean
  limitHit: boolean
  withIcon: boolean
  canClear: boolean
  session: number
  commandRef: RefObject<HTMLDivElement | null>
  inputRef: RefObject<HTMLInputElement | null>
  countRef: RefObject<HTMLSpanElement | null>
  onRegisterItem: (value: string, node: HTMLElement | null) => void
  onToggle: (value: string) => void
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  onClear: () => void
}) {
  return (
    <>
      <Command key={session} ref={commandRef} className="ir-multi-select-command" label={label} loop>
        <div
          className="ir-query ir-multi-select-query"
          {...pressFeedback}
          onClick={() => inputRef.current?.focus()}
        >
          <Search size={16} aria-hidden />
          <Command.Input
            ref={inputRef}
            placeholder={'Search ' + label.toLowerCase() + '…'}
            onKeyDown={onInputKeyDown}
          />
        </div>
        <Command.List className="ir-multi-select-list" label={label} aria-multiselectable="true">
          <Command.Empty className="ir-multi-select-empty">No matches</Command.Empty>
          {options.map((option) => {
            const checked = selectedSet.has(option.value)
            const capped = atMax && !checked && !option.disabled
            return (
              <MultiSelectOption
                key={option.value}
                option={option}
                checked={checked}
                capped={capped}
                withIcon={withIcon}
                onRegister={onRegisterItem}
                onToggle={onToggle}
              />
            )
          })}
        </Command.List>
      </Command>
      {/* Keep Clear outside Command so Enter on Clear never toggles a list option. */}
      <div className="ir-multi-select-footer">
        <span
          ref={countRef}
          className="ir-value ir-multi-select-count"
          data-limit={atMax || undefined}
          role="status"
          aria-atomic="true"
        >
          {limit != null
            ? limitHit
              ? selectedCount + '/' + limit + ' max reached'
              : selectedCount + '/' + limit + ' selected'
            : selectedCount + ' selected'}
        </span>
        <ActionKey
          className="ir-multi-select-clear"
          disabled={!canClear}
          onClick={onClear}
        >
          Clear
        </ActionKey>
      </div>
    </>
  )
}

export function MultiSelect({
  label,
  options,
  placeholder = 'Select…',
  max,
  disabled,
  name,
  ...props
}: MultiSelectProps) {
  const [raw, set] = useValue<string[]>(props, [])
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState(0)
  const [limitHit, setLimitHit] = useState(false)
  const commandRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef(new Map<string, HTMLElement>())
  const repeatingRef = useRef(false)

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
    }
  }, [disabled, open])

  const { byValue, withIcon } = useMemo(() => {
    const map = new Map<string, Choice>()
    let hasIcon = false
    for (const option of options) {
      map.set(option.value, option)
      if (option.icon) hasIcon = true
    }
    return { byValue: map, withIcon: hasIcon }
  }, [options])

  const { selected, selectedSet, chosen, lockedSelected } = useMemo(() => {
    const values: string[] = []
    const setIds = new Set<string>()
    const items: Choice[] = []
    const locked: string[] = []
    for (const item of raw) {
      const option = byValue.get(item)
      if (option && !setIds.has(item)) {
        setIds.add(item)
        values.push(item)
        items.push(option)
        if (option.disabled) locked.push(item)
      }
    }
    return { selected: values, selectedSet: setIds, chosen: items, lockedSelected: locked }
  }, [raw, byValue])

  const limit = max != null && Number.isFinite(max) ? Math.max(0, Math.floor(max)) : undefined
  const atMax = limit != null && selected.length >= limit
  const canClear = selected.length > lockedSelected.length

  useEffect(() => {
    if ((!atMax || !open) && limitHit) setLimitHit(false)
  }, [atMax, open, limitHit])

  function onOpenChange(next: boolean) {
    if (disabled && next) return
    if (next) setSession((s) => s + 1)
    setOpen(next)
    if (!next) {
      setLimitHit(false)
      repeatingRef.current = false
    }
  }

  const toggleOptionRef = useRef<(itemValue: string) => void>(() => {})
  toggleOptionRef.current = (itemValue: string) => {
    const option = byValue.get(itemValue)
    if (disabled || !option || option.disabled) return
    if (selectedSet.has(itemValue)) {
      setLimitHit(false)
      set(selected.filter((entry) => entry !== itemValue))
    } else if (!atMax) {
      setLimitHit(false)
      set([...selected, itemValue])
    } else if (!repeatingRef.current) {
      respond(itemRefs.current.get(itemValue), 'refuse')
      respond(countRef.current, 'pop')
      if (!limitHit) setLimitHit(true)
    }
    inputRef.current?.focus({ preventScroll: true })
  }

  const handleToggleOption = useCallback((itemValue: string) => {
    toggleOptionRef.current(itemValue)
  }, [])

  const registerItem = useCallback((itemValue: string, node: HTMLElement | null) => {
    if (node) itemRefs.current.set(itemValue, node)
    else itemRefs.current.delete(itemValue)
  }, [])

  const inputKeyDownRef = useRef<(event: KeyboardEvent<HTMLInputElement>) => void>(() => {})
  inputKeyDownRef.current = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const hasQuery = event.currentTarget.value.length > 0
    if (event.key === ' ' && !hasQuery) {
      event.preventDefault()
      if (event.repeat) return
      const active = commandRef.current?.querySelector<HTMLElement>(
        '[cmdk-item][data-selected="true"]:not([data-disabled="true"])'
      )
      const itemValue = active?.dataset.option
      if (itemValue !== undefined) {
        if (active && !active.dataset.capped) pulse(active)
        toggleOptionRef.current(itemValue)
      }
    } else if (event.key === 'Backspace' && !hasQuery && selected.length > 0) {
      event.preventDefault()
      for (let i = selected.length - 1; i >= 0; i--) {
        if (!byValue.get(selected[i])?.disabled) {
          setLimitHit(false)
          set(selected.filter((_, idx) => idx !== i))
          break
        }
      }
    }
  }

  const handleInputKeyDown = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    inputKeyDownRef.current(event)
  }, [])

  const handleClear = useCallback(() => {
    setLimitHit(false)
    set(lockedSelected)
    inputRef.current?.focus({ preventScroll: true })
  }, [lockedSelected, set])

  const visible = chosen.slice(0, 2)
  const overflow = chosen.length - visible.length
  const summary = chosen.length ? visible.map((option) => option.label).join(', ') : placeholder
  const allLabels = chosen.length > 2 ? chosen.map((option) => option.label).join(', ') : undefined

  return (
    <>
      {name &&
        selected.map((item) => <input key={item} type="hidden" name={name} disabled={disabled} value={item} />)}
      <P.Root open={open} onOpenChange={onOpenChange}>
        <P.Trigger asChild>
          <button
            {...pressFeedback}
            type="button"
            className="iris ir-multi-select"
            disabled={disabled}
            data-disabled={disabled || undefined}
            data-placeholder={chosen.length === 0 ? '' : undefined}
            onKeyDown={(event) => {
              if (
                !disabled &&
                !event.ctrlKey &&
                !event.metaKey &&
                (event.key === 'ArrowDown' || event.key === 'ArrowUp')
              ) {
                event.preventDefault()
                onOpenChange(true)
              }
            }}
          >
            <span className="ir-sr">{label}: </span>
            <span className="ir-multi-select-value" title={allLabels}>
              <span className="ir-multi-select-labels">{summary}</span>
              {overflow > 0 && (
                <>
                  <span className="ir-sr"> </span>
                  <span className="ir-multi-select-more">+{overflow}</span>
                </>
              )}
            </span>
            <ChevronsUpDown size={16} className="ir-multi-select-chevron" aria-hidden />
          </button>
        </P.Trigger>
        <P.Portal>
          <P.Content
            className="iris ir-float ir-multi-select-panel"
            aria-label={label}
            align="start"
            sideOffset={8}
            collisionPadding={16}
            onPointerDownCapture={finishEntry}
            onKeyDownCapture={(event) => {
              repeatingRef.current = event.repeat
              finishEntry(event)
            }}
            onKeyUpCapture={() => {
              repeatingRef.current = false
            }}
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
            <MultiSelectPanel
              label={label}
              options={options}
              selectedSet={selectedSet}
              selectedCount={selected.length}
              limit={limit}
              atMax={atMax}
              limitHit={limitHit}
              withIcon={withIcon}
              canClear={canClear}
              session={session}
              commandRef={commandRef}
              inputRef={inputRef}
              countRef={countRef}
              onRegisterItem={registerItem}
              onToggle={handleToggleOption}
              onInputKeyDown={handleInputKeyDown}
              onClear={handleClear}
            />
          </P.Content>
        </P.Portal>
      </P.Root>
    </>
  )
}
