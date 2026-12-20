import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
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
  const [query, setQuery] = useState('')
  const [limitHit, setLimitHit] = useState(false)
  const commandRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef(new Map<string, HTMLElement>())
  const repeatingRef = useRef(false)

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
      setQuery('')
    }
  }, [disabled, open])

  const byValue = new Map(options.map((option) => [option.value, option]))
  const selected: string[] = []
  const chosen: Choice[] = []
  for (const item of raw) {
    const option = byValue.get(item)
    if (option && !selected.includes(item)) {
      selected.push(item)
      chosen.push(option)
    }
  }

  const limit = max != null && Number.isFinite(max) ? Math.max(0, Math.floor(max)) : undefined
  const atMax = limit != null && selected.length >= limit
  const withIcon = options.some((option) => option.icon)
  const lockedSelected = selected.filter((item) => byValue.get(item)?.disabled)
  const canClear = selected.length > lockedSelected.length

  useEffect(() => {
    if ((!atMax || !open) && limitHit) setLimitHit(false)
  }, [atMax, open, limitHit])

  function onOpenChange(next: boolean) {
    if (disabled && next) return
    setOpen(next)
    if (!next) {
      setQuery('')
      setLimitHit(false)
      repeatingRef.current = false
    }
  }

  function toggleOption(itemValue: string) {
    const option = byValue.get(itemValue)
    if (disabled || !option || option.disabled) return
    if (selected.includes(itemValue)) {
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

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === ' ' && !query) {
      event.preventDefault()
      if (event.repeat) return
      const active = commandRef.current?.querySelector<HTMLElement>(
        '[cmdk-item][data-selected="true"]:not([data-disabled="true"])'
      )
      const itemValue = active?.dataset.option
      if (itemValue !== undefined) {
        if (active && !active.dataset.capped) pulse(active)
        toggleOption(itemValue)
      }
    } else if (event.key === 'Backspace' && !query && selected.length > 0) {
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
            <Command ref={commandRef} className="ir-multi-select-command" label={label} loop>
              <div
                className="ir-query ir-multi-select-query"
                {...pressFeedback}
                onClick={() => inputRef.current?.focus()}
              >
                <Search size={16} aria-hidden />
                <Command.Input
                  ref={inputRef}
                  value={query}
                  onValueChange={setQuery}
                  placeholder={'Search ' + label.toLowerCase() + '…'}
                  onKeyDown={onInputKeyDown}
                />
              </div>
              <Command.List className="ir-multi-select-list" label={label} aria-multiselectable="true">
                <Command.Empty className="ir-multi-select-empty">No matches</Command.Empty>
                {options.map((option) => {
                  const checked = selected.includes(option.value)
                  const capped = atMax && !checked && !option.disabled
                  return (
                    <Command.Item
                      key={option.value}
                      ref={(node) => {
                        if (node) itemRefs.current.set(option.value, node)
                        else itemRefs.current.delete(option.value)
                      }}
                      {...(capped ? {} : pressFeedback)}
                      className="ir-option ir-multi-select-option"
                      value={option.value}
                      keywords={[option.label]}
                      data-option={option.value}
                      data-checked={checked ? 'true' : undefined}
                      data-capped={capped ? 'true' : undefined}
                      disabled={!!option.disabled}
                      onSelect={() => toggleOption(option.value)}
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
                    ? selected.length + '/' + limit + ' max reached'
                    : selected.length + '/' + limit + ' selected'
                  : selected.length + ' selected'}
              </span>
              <ActionKey
                className="ir-multi-select-clear"
                disabled={!canClear}
                onClick={() => {
                  setLimitHit(false)
                  set(lockedSelected)
                  inputRef.current?.focus({ preventScroll: true })
                }}
              >
                Clear
              </ActionKey>
            </div>
          </P.Content>
        </P.Portal>
      </P.Root>
    </>
  )
}
