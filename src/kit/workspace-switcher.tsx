import { useEffect, useMemo, useRef, useState, type ReactNode, type SyntheticEvent } from 'react'
import * as P from 'radix-ui/popover'
import { Command } from 'cmdk'
import Check from 'lucide-react/icons/check'
import ChevronsUpDown from 'lucide-react/icons/chevrons-up-down'
import Plus from 'lucide-react/icons/plus'
import Search from 'lucide-react/icons/search'
import { fromPointer, pressFeedback } from './press'
import { useValue, type ControlSize, type ValueProps } from './shared'

export interface WorkspaceOption {
  value: string
  label: string
  detail?: string
  icon?: ReactNode
  disabled?: boolean
}

export interface WorkspaceSwitcherProps extends ValueProps<string> {
  label: string
  options: readonly WorkspaceOption[]
  onCreate?: () => void
  createLabel?: string
  searchable?: boolean
  disabled?: boolean
  /** `small` keeps the name on one 32 px line and leaves details to the menu. */
  size?: ControlSize
  /** Drop the frame, for a switcher that heads a sidebar. */
  plain?: boolean
}

function monogram(name: string) {
  const letters = name
    .trim()
    .split(/[\s\-_/]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toUpperCase()
  return letters || '?'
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

export function WorkspaceSwitcher({
  label,
  options,
  onCreate,
  createLabel = 'New workspace',
  searchable,
  disabled,
  size = 'medium',
  plain,
  ...props
}: WorkspaceSwitcherProps) {
  const fallback = options.find((option) => !option.disabled)?.value ?? options[0]?.value ?? ''
  const [value, set] = useValue<string>(props, fallback)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [swapped, markSwapped] = useState(false)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const createRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef(false)
  const usedPointerRef = useRef(false)

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
      setQuery('')
    }
  }, [disabled, open])

  const isOpen = open && !disabled
  const isSearchable = searchable ?? options.length > 6
  const monograms = useMemo(
    () => new Map(options.map((option) => [option.value, option.icon ? '' : monogram(option.label)])),
    [options]
  )
  const selected = useMemo(() => options.find((option) => option.value === value), [options, value])
  const initialHighlight =
    selected && !selected.disabled ? selected.value : options.find((option) => !option.disabled)?.value

  function onOpenChange(next: boolean) {
    if (disabled && next) return
    if (next) usedPointerRef.current = false
    setOpen(next)
    if (!next) setQuery('')
  }

  function choose(option: WorkspaceOption) {
    if (disabled || option.disabled) return
    if (option.value !== value) {
      markSwapped(true)
      set(option.value)
    }
    returnFocusRef.current = true
    // Return focus before closing so inert on the exiting panel cannot drop focus to body.
    if (triggerRef.current) {
      if (usedPointerRef.current) fromPointer(triggerRef.current)
      triggerRef.current.focus()
    }
    setOpen(false)
    setQuery('')
  }

  return (
    <P.Root open={isOpen} onOpenChange={onOpenChange}>
      <P.Trigger asChild>
        <button
          ref={triggerRef}
          {...pressFeedback}
          type="button"
          className="iris ir-workspace-switcher-trigger"
          data-size={size}
          data-plain={plain || undefined}
          disabled={disabled}
          data-disabled={disabled || undefined}
          data-placeholder={!selected ? '' : undefined}
          onKeyDown={(event) => {
            if (!disabled && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault()
              onOpenChange(true)
            }
          }}
        >
          <span className="ir-sr">{label}: </span>
          <span
            key={selected?.value ?? ''}
            className="ir-workspace-switcher-body"
            data-swap={swapped || undefined}
          >
            <span className="ir-workspace-switcher-tile" aria-hidden="true">
              {selected ? (selected.icon ?? monograms.get(selected.value) ?? '?') : '?'}
            </span>
            <span className="ir-workspace-switcher-copy">
              <span className="ir-workspace-switcher-name">{selected?.label ?? label}</span>
              {selected?.detail && size !== 'small' && (
                <>
                  <span className="ir-sr">, </span>
                  <span className="ir-workspace-switcher-detail">{selected.detail}</span>
                </>
              )}
            </span>
          </span>
          <ChevronsUpDown size={15} className="ir-workspace-switcher-chevron" aria-hidden="true" />
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content
          className="iris ir-float ir-workspace-switcher-panel"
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
            if (options.length === 0) {
              if (createRef.current) {
                event.preventDefault()
                createRef.current.focus()
              }
              return
            }
            event.preventDefault()
            if (isSearchable) inputRef.current?.focus()
            else listRef.current?.focus()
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
              if (!currentFocus || currentFocus === doc?.body || (panel instanceof HTMLElement && panel.contains(currentFocus))) {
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
          {options.length > 0 ? (
            <Command
              className="ir-workspace-switcher-command"
              data-searchable={isSearchable || undefined}
              label={label}
              defaultValue={initialHighlight}
              loop
            >
              {isSearchable && (
                <div
                  className="ir-query ir-workspace-switcher-query"
                  {...pressFeedback}
                  onClick={() => inputRef.current?.focus()}
                >
                  <Search size={15} aria-hidden="true" />
                  <Command.Input
                    ref={inputRef}
                    value={query}
                    onValueChange={setQuery}
                    placeholder={'Search ' + label.toLowerCase() + '…'}
                  />
                </div>
              )}
              <Command.List
                ref={listRef}
                className="ir-workspace-switcher-list"
                label={label}
                onMouseDown={(event) => {
                  // Keep keyboard focus inside the command list when clicking non-interactive space.
                  if (event.target instanceof Element && !event.target.closest('input')) event.preventDefault()
                }}
              >
                {isSearchable && (
                  <Command.Empty className="ir-workspace-switcher-empty">No matches</Command.Empty>
                )}
                {options.map((option) => {
                  const chosen = option.value === value
                  return (
                    <Command.Item
                      key={option.value}
                      {...pressFeedback}
                      className="ir-option ir-workspace-switcher-option"
                      value={option.value}
                      keywords={option.detail ? [option.label, option.detail] : [option.label]}
                      data-chosen={chosen || undefined}
                      disabled={option.disabled}
                      onSelect={() => choose(option)}
                    >
                      <span className="ir-workspace-switcher-option-main">
                        <span className="ir-workspace-switcher-tile" aria-hidden="true">
                          {option.icon ?? monograms.get(option.value) ?? '?'}
                        </span>
                        <span className="ir-workspace-switcher-copy">
                          <span className="ir-workspace-switcher-name">
                            {option.label}
                            {chosen && <span className="ir-sr">, current</span>}
                          </span>
                          {option.detail && (
                            <span className="ir-workspace-switcher-detail">{option.detail}</span>
                          )}
                        </span>
                      </span>
                      {chosen && (
                        <span className="ir-mark ir-workspace-switcher-check" aria-hidden="true">
                          <Check size={15} />
                        </span>
                      )}
                    </Command.Item>
                  )
                })}
              </Command.List>
            </Command>
          ) : (
            <div className="ir-workspace-switcher-empty" role="status">
              No workspaces
            </div>
          )}
          {onCreate && (
            <div className="ir-workspace-switcher-footer">
              <button
                ref={createRef}
                type="button"
                {...pressFeedback}
                className="ir-workspace-switcher-create"
                onClick={() => {
                  setOpen(false)
                  setQuery('')
                  onCreate()
                }}
              >
                <span className="ir-contact">
                  <span className="ir-workspace-switcher-create-icon" aria-hidden="true">
                    <Plus size={14} />
                  </span>
                  <span className="ir-cut">{createLabel}</span>
                </span>
              </button>
            </div>
          )}
        </P.Content>
      </P.Portal>
    </P.Root>
  )
}
