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
import { flushSync } from 'react-dom'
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

const PersonAvatar = memo(function PersonAvatar({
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
  const initials = useMemo(() => initialsFor(name), [name])

  useEffect(() => {
    const img = imgRef.current
    if (avatar && img && img.complete && img.naturalWidth === 0) setFailed(avatar)
  }, [avatar])

  return (
    <span className="ir-person-picker-avatar" data-size={size} aria-hidden="true">
      {showImage ? (
        <img ref={imgRef} src={avatar} alt="" onError={() => setFailed(avatar!)} />
      ) : (
        initials
      )}
    </span>
  )
})

const PersonRow = memo(function PersonRow({
  person,
  checked,
  disabled,
  onSelect,
}: {
  person: PersonOption
  checked: boolean
  disabled: boolean
  onSelect: (value: string) => void
}) {
  const keywords = useMemo(
    () => (person.detail ? [person.name, person.detail] : [person.name]),
    [person.name, person.detail]
  )
  const handleSelect = useCallback(() => onSelect(person.value), [onSelect, person.value])

  return (
    <Command.Item
      {...pressFeedback}
      className="ir-option ir-person-picker-option"
      value={person.value}
      keywords={keywords}
      data-person={person.value}
      data-chosen={checked ? 'true' : undefined}
      disabled={disabled}
      onSelect={handleSelect}
    >
      <PersonAvatar name={person.name} avatar={person.avatar} size="md" />
      <span className="ir-person-picker-info">
        <span className="ir-person-picker-name">
          {person.name}
          {checked && <span className="ir-sr">, assigned</span>}
        </span>
        {person.detail && <span className="ir-person-picker-detail">{person.detail}</span>}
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
})

function PersonPickerPanel({
  label,
  people,
  selectedSet,
  selectedCount,
  multiple,
  limit,
  effectiveLimit,
  atMax,
  session,
  commandRef,
  inputRef,
  onSelectPerson,
  onInputKeyDown,
  onUnassign,
}: {
  label: string
  people: readonly PersonOption[]
  selectedSet: ReadonlySet<string>
  selectedCount: number
  multiple: boolean
  limit: number | undefined
  effectiveLimit: number | undefined
  atMax: boolean
  session: number
  commandRef: RefObject<HTMLDivElement | null>
  inputRef: RefObject<HTMLInputElement | null>
  onSelectPerson: (value: string) => void
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  onUnassign: () => void
}) {
  return (
    <>
      <Command key={session} ref={commandRef} className="ir-person-picker-command" label={label} loop>
        <div
          className="ir-query ir-person-picker-query"
          {...pressFeedback}
          onClick={() => inputRef.current?.focus()}
        >
          <Search size={16} aria-hidden="true" />
          <Command.Input
            ref={inputRef}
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
            const checked = selectedSet.has(person.value)
            const itemDisabled =
              Boolean(person.disabled) ||
              (multiple && atMax && !checked) ||
              (!multiple && effectiveLimit === 0 && !checked)
            return (
              <PersonRow
                key={person.value}
                person={person}
                checked={checked}
                disabled={itemDisabled}
                onSelect={onSelectPerson}
              />
            )
          })}
        </Command.List>
      </Command>
      {/* Keep Unassign outside Command so Enter on Unassign never activates a list item. */}
      <div className="ir-person-picker-footer" data-single={!multiple ? '' : undefined}>
        {multiple && (
          <span className="ir-value ir-person-picker-count" role="status">
            {limit != null ? `${selectedCount}/${limit}` : selectedCount} assigned
          </span>
        )}
        <ActionKey
          className="ir-person-picker-unassign"
          disabled={selectedCount === 0}
          onClick={onUnassign}
        >
          {!multiple && <UserX size={14} aria-hidden="true" />}
          Unassign
        </ActionKey>
      </div>
    </>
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
  const [session, setSession] = useState(0)
  const [changed, setChanged] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const commandRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const returnFocusRef = useRef(false)
  const usedPointerRef = useRef(false)

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
    }
  }, [disabled, open])

  const byValue = useMemo(() => {
    const map = new Map<string, PersonOption>()
    for (const person of people) map.set(person.value, person)
    return map
  }, [people])

  const limit = max != null && Number.isFinite(max) ? Math.max(0, Math.floor(max)) : undefined
  const effectiveLimit = multiple ? limit : limit != null ? Math.min(1, limit) : 1

  const { selected, selectedSet, chosen } = useMemo(() => {
    const values: string[] = []
    const setIds = new Set<string>()
    const items: PersonOption[] = []
    for (const item of raw) {
      const person = byValue.get(item)
      if (!person || setIds.has(item)) continue
      if (effectiveLimit != null && values.length >= effectiveLimit) break
      setIds.add(item)
      values.push(item)
      items.push(person)
    }
    return { selected: values, selectedSet: setIds, chosen: items }
  }, [raw, byValue, effectiveLimit])

  const atMax = effectiveLimit != null && selected.length >= effectiveLimit
  const isOpen = open && !disabled

  function onOpenChange(next: boolean) {
    if (disabled && next) return
    if (next) {
      usedPointerRef.current = false
      setSession((s) => s + 1)
    }
    setOpen(next)
  }

  function closeToTrigger() {
    returnFocusRef.current = true
    flushSync(() => {
      onOpenChange(false)
    })
    if (triggerRef.current) {
      if (usedPointerRef.current) fromPointer(triggerRef.current)
      triggerRef.current.focus()
    }
  }

  const selectPersonRef = useRef<(personValue: string) => void>(() => {})
  selectPersonRef.current = (personValue: string) => {
    const person = byValue.get(personValue)
    if (disabled || !person || person.disabled) return
    setChanged(true)
    if (!multiple) {
      if (selectedSet.has(personValue)) {
        set([])
      } else if (effectiveLimit === undefined || effectiveLimit > 0) {
        set([personValue])
      }
      closeToTrigger()
      return
    }
    if (selectedSet.has(personValue)) {
      set(selected.filter((entry) => entry !== personValue))
    } else if (!atMax) {
      set([...selected, personValue])
    }
    inputRef.current?.focus({ preventScroll: true })
  }

  const handleSelectPerson = useCallback((personValue: string) => {
    selectPersonRef.current(personValue)
  }, [])

  const unassignRef = useRef<() => void>(() => {})
  unassignRef.current = () => {
    if (disabled || selected.length === 0) return
    setChanged(true)
    set([])
    if (!multiple) {
      closeToTrigger()
    } else {
      inputRef.current?.focus({ preventScroll: true })
    }
  }

  const handleUnassign = useCallback(() => {
    unassignRef.current()
  }, [])

  const inputKeyDownRef = useRef<(event: KeyboardEvent<HTMLInputElement>) => void>(() => {})
  inputKeyDownRef.current = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const hasQuery = event.currentTarget.value.length > 0
    if (multiple && event.key === ' ' && !hasQuery) {
      event.preventDefault()
      const active = commandRef.current?.querySelector<HTMLElement>(
        '[cmdk-item][data-selected="true"]:not([aria-disabled="true"])'
      )
      const personValue = active?.dataset.person
      if (personValue !== undefined) {
        if (active) pulse(active)
        selectPersonRef.current(personValue)
      }
    } else if (event.key === 'Backspace' && !hasQuery && selected.length > 0) {
      event.preventDefault()
      setChanged(true)
      set(selected.slice(0, -1))
    }
  }

  const handleInputKeyDown = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    inputKeyDownRef.current(event)
  }, [])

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
            <PersonPickerPanel
              label={label}
              people={people}
              selectedSet={selectedSet}
              selectedCount={selected.length}
              multiple={multiple}
              limit={limit}
              effectiveLimit={effectiveLimit}
              atMax={atMax}
              session={session}
              commandRef={commandRef}
              inputRef={inputRef}
              onSelectPerson={handleSelectPerson}
              onInputKeyDown={handleInputKeyDown}
              onUnassign={handleUnassign}
            />
          </P.Content>
        </P.Portal>
      </P.Root>
    </>
  )
}
