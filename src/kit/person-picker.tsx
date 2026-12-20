import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import * as P from 'radix-ui/popover'
import { Command } from 'cmdk'
import ChevronsUpDown from 'lucide-react/icons/chevrons-up-down'
import Search from 'lucide-react/icons/search'
import User from 'lucide-react/icons/user'
import UserX from 'lucide-react/icons/user-x'
import { fromPointer, pressFeedback, pulse } from './press'
import { ActionKey, useValue, type ValueProps } from './shared'

export interface PersonOption {
  value: string
  name: string
  detail?: string
  avatar?: string
  disabled?: boolean
}

export interface PersonPickerProps extends ValueProps<string[]> {
  label: string
  people: readonly PersonOption[]
  multiple?: boolean
  max?: number
  placeholder?: string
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

function initialsFor(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toUpperCase() || '?'
  )
}

function PersonAvatar({
  name,
  avatar,
  size = 'sm',
}: {
  name: string
  avatar?: string
  size?: 'sm' | 'md'
}) {
  const [failed, setFailed] = useState('')
  const imgRef = useRef<HTMLImageElement>(null)
  const showImage = Boolean(avatar && failed !== avatar)

  useEffect(() => {
    const img = imgRef.current
    if (avatar && img && img.complete && img.naturalWidth === 0) setFailed(avatar)
  }, [avatar])

  return (
    <span className="ir-person-picker-avatar" data-size={size} aria-hidden="true">
      {showImage ? (
        <img ref={imgRef} src={avatar} alt="" onError={() => setFailed(avatar!)} />
      ) : (
        initialsFor(name)
      )}
    </span>
  )
}

export function PersonPicker({
  label,
  people = [],
  multiple = false,
  max,
  placeholder = 'Assign',
  disabled,
  name,
  ...props
}: PersonPickerProps) {
  const [raw, set] = useValue<string[]>(props, [])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [changed, setChanged] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const commandRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const returnFocusRef = useRef(false)
  const usedPointerRef = useRef(false)

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
      setQuery('')
    }
  }, [disabled, open])

  const byValue = new Map(people.map((person) => [person.value, person]))
  const limit = max != null && Number.isFinite(max) ? Math.max(0, Math.floor(max)) : undefined
  const effectiveLimit = multiple ? limit : limit != null ? Math.min(1, limit) : 1

  const selected: string[] = []
  const chosen: PersonOption[] = []
  for (const item of raw) {
    const person = byValue.get(item)
    if (!person || selected.includes(item)) continue
    if (effectiveLimit != null && selected.length >= effectiveLimit) break
    selected.push(item)
    chosen.push(person)
  }

  const atMax = effectiveLimit != null && selected.length >= effectiveLimit
  const isOpen = open && !disabled

  function onOpenChange(next: boolean) {
    if (disabled && next) return
    if (next) usedPointerRef.current = false
    setOpen(next)
    if (!next) setQuery('')
  }

  function closeToTrigger() {
    returnFocusRef.current = true
    if (triggerRef.current) {
      if (usedPointerRef.current) fromPointer(triggerRef.current)
      triggerRef.current.focus()
    }
    onOpenChange(false)
  }

  function selectPerson(personValue: string) {
    const person = byValue.get(personValue)
    if (disabled || !person || person.disabled) return
    setChanged(true)
    if (!multiple) {
      if (selected.includes(personValue)) {
        set([])
      } else if (effectiveLimit === undefined || effectiveLimit > 0) {
        set([personValue])
      }
      closeToTrigger()
      return
    }
    if (selected.includes(personValue)) {
      set(selected.filter((entry) => entry !== personValue))
    } else if (!atMax) {
      set([...selected, personValue])
    }
    inputRef.current?.focus({ preventScroll: true })
  }

  function unassign() {
    if (disabled || selected.length === 0) return
    setChanged(true)
    set([])
    if (!multiple) {
      closeToTrigger()
    } else {
      inputRef.current?.focus({ preventScroll: true })
    }
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (multiple && event.key === ' ' && !query) {
      event.preventDefault()
      const active = commandRef.current?.querySelector<HTMLElement>(
        '[cmdk-item][data-selected="true"]:not([aria-disabled="true"])'
      )
      const personValue = active?.dataset.person
      if (personValue !== undefined) {
        if (active) pulse(active)
        selectPerson(personValue)
      }
    } else if (event.key === 'Backspace' && !query && selected.length > 0) {
      event.preventDefault()
      setChanged(true)
      set(selected.slice(0, -1))
    }
  }

  const visibleAvatars = chosen.slice(0, 3)
  const overflow = chosen.length - visibleAvatars.length
  const allNames = chosen.map((person) => person.name).join(', ')
  const accessibleSummary = chosen.length > 0 ? allNames : placeholder
  const selectionKey = selected.join('\0') || 'empty'

  return (
    <>
      {name &&
        selected.map((item) => (
          <input key={item} type="hidden" name={name} disabled={disabled} value={item} />
        ))}
      <P.Root open={isOpen} onOpenChange={onOpenChange}>
        <P.Trigger asChild>
          <button
            ref={triggerRef}
            {...pressFeedback}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-label={`${label}: ${accessibleSummary}`}
            className="iris ir-person-picker"
            disabled={disabled}
            data-disabled={disabled || undefined}
            data-placeholder={chosen.length === 0 ? '' : undefined}
            onKeyDown={(event) => {
              if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !disabled) {
                event.preventDefault()
                onOpenChange(true)
              }
            }}
          >
            <span
              key={selectionKey}
              className={'ir-person-picker-value' + (changed ? ' ir-change' : '')}
              title={chosen.length > 1 ? allNames : undefined}
              aria-hidden="true"
            >
              {chosen.length === 0 ? (
                <>
                  <span className="ir-person-picker-empty-avatar">
                    <User size={13} />
                  </span>
                  <span className="ir-person-picker-label">{placeholder}</span>
                </>
              ) : chosen.length === 1 ? (
                <>
                  <PersonAvatar name={chosen[0].name} avatar={chosen[0].avatar} size="sm" />
                  <span className="ir-person-picker-label">{chosen[0].name}</span>
                </>
              ) : (
                <>
                  <span className="ir-person-picker-stack">
                    {visibleAvatars.map((person) => (
                      <PersonAvatar
                        key={person.value}
                        name={person.name}
                        avatar={person.avatar}
                        size="sm"
                      />
                    ))}
                    {overflow > 0 && (
                      <span
                        className="ir-person-picker-avatar ir-person-picker-more"
                        data-size="sm"
                      >
                        +{overflow}
                      </span>
                    )}
                  </span>
                  <span className="ir-person-picker-label">{chosen.length} people</span>
                </>
              )}
            </span>
            <ChevronsUpDown size={16} className="ir-person-picker-chevron" aria-hidden="true" />
          </button>
        </P.Trigger>
        <P.Portal>
          <P.Content
            className="iris ir-float ir-person-picker-panel"
            aria-label={label}
            align="start"
            sideOffset={8}
            collisionPadding={16}
            onPointerDownCapture={(event) => {
              usedPointerRef.current = true
              finishEntry(event)
            }}
            onKeyDownCapture={(event) => {
              usedPointerRef.current = false
              finishEntry(event)
            }}
            onInputCapture={finishEntry}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              inputRef.current?.focus()
            }}
            onEscapeKeyDown={(event) => {
              if (event.isComposing) event.preventDefault()
            }}
            onCloseAutoFocus={(event) => {
              if (returnFocusRef.current) {
                returnFocusRef.current = false
                const panel = event.target
                const doc = panel instanceof HTMLElement ? panel.ownerDocument : undefined
                const currentFocus = doc?.activeElement
                if (
                  !currentFocus ||
                  currentFocus === doc?.body ||
                  (panel instanceof HTMLElement && panel.contains(currentFocus))
                ) {
                  event.preventDefault()
                  if (triggerRef.current) {
                    if (usedPointerRef.current) fromPointer(triggerRef.current)
                    triggerRef.current.focus()
                  }
                  return
                }
              }
              preserveNewFocus(event)
            }}
          >
            <Command ref={commandRef} className="ir-person-picker-command" label={label} loop>
              <div
                className="ir-query ir-person-picker-query"
                {...pressFeedback}
                onClick={() => inputRef.current?.focus()}
              >
                <Search size={16} aria-hidden="true" />
                <Command.Input
                  ref={inputRef}
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Search people…"
                  onKeyDown={onInputKeyDown}
                />
              </div>
              <Command.List
                className="ir-person-picker-list"
                label={label}
                aria-multiselectable={multiple || undefined}
              >
                <Command.Empty className="ir-person-picker-empty">No matching people</Command.Empty>
                {people.map((person) => {
                  const checked = selected.includes(person.value)
                  const itemDisabled =
                    Boolean(person.disabled) ||
                    (multiple && atMax && !checked) ||
                    (!multiple && effectiveLimit === 0 && !checked)
                  return (
                    <Command.Item
                      key={person.value}
                      {...pressFeedback}
                      className="ir-option ir-person-picker-option"
                      value={person.value}
                      keywords={person.detail ? [person.name, person.detail] : [person.name]}
                      data-person={person.value}
                      data-chosen={checked ? 'true' : undefined}
                      disabled={itemDisabled}
                      onSelect={() => selectPerson(person.value)}
                    >
                      <PersonAvatar name={person.name} avatar={person.avatar} size="md" />
                      <span className="ir-person-picker-info">
                        <span className="ir-person-picker-name">
                          {person.name}
                          {checked && <span className="ir-sr">, assigned</span>}
                        </span>
                        {person.detail && (
                          <span className="ir-person-picker-detail">{person.detail}</span>
                        )}
                      </span>
                      {checked && (
                        <span className="ir-person-picker-check" aria-hidden="true">
                          <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                            <path
                              pathLength="1"
                              d="M3 7.75 6.1 10.85 12 4.5"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </span>
                      )}
                    </Command.Item>
                  )
                })}
              </Command.List>
            </Command>
            {/* Keep Unassign outside Command so Enter on Unassign never activates a list item. */}
            <div className="ir-person-picker-footer" data-single={!multiple ? '' : undefined}>
              {multiple && (
                <span
                  className="ir-value ir-person-picker-count"
                  role="status"
                >
                  {limit != null ? `${selected.length}/${limit}` : selected.length} assigned
                </span>
              )}
              <ActionKey
                className="ir-person-picker-unassign"
                disabled={selected.length === 0}
                onClick={unassign}
              >
                {!multiple && <UserX size={14} aria-hidden="true" />}
                Unassign
              </ActionKey>
            </div>
          </P.Content>
        </P.Portal>
      </P.Root>
    </>
  )
}
