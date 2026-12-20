import { Fragment, useRef, useState, type ReactNode, type ReactElement, type SyntheticEvent } from 'react'
import * as A from 'radix-ui/alert-dialog'
import * as H from 'radix-ui/hover-card'
import * as C from 'radix-ui/context-menu'
import Check from 'lucide-react/icons/check'
import ChevronDown from 'lucide-react/icons/chevron-down'
import { Button } from './controls'
import * as D from 'radix-ui/dialog'
import * as M from 'radix-ui/dropdown-menu'
import * as T from 'radix-ui/tooltip'
import * as P from 'radix-ui/popover'
import { Command } from 'cmdk'
import CornerDownLeft from 'lucide-react/icons/corner-down-left'
import Search from 'lucide-react/icons/search'
import SearchX from 'lucide-react/icons/search-x'
import X from 'lucide-react/icons/x'
import { isMenuKey, openContextMenuAt } from './menu'
import { pressFeedback } from './press'

interface LayerProps {
  trigger: ReactElement
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}
// A press or keystroke can arrive before an editable panel has finished entering.
function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}
const directInput = {
  onPointerDownCapture: finishEntry,
  onKeyDownCapture: finishEntry,
  onInputCapture: finishEntry,
}

// A user can start the next task while a closing layer is still fading out.
function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) event.preventDefault()
}

// Inherit scoped data-theme / data-motion when portaling out of a themed subtree,
// while leaving document-level attributes untouched so live theme toggles still apply.
function readScopedAttr(el: Element | null | undefined, attr: string) {
  if (!el) return null
  const host = el.closest(`[${attr}]`)
  const doc = el.ownerDocument
  if (!host || host === doc.documentElement || host === doc.body) return null
  return host.getAttribute(attr)
}

function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const doc = target.ownerDocument
  const origin = source?.isConnected ? source : doc.activeElement
  if (origin && target.contains(origin)) return
  const theme = readScopedAttr(origin, 'data-theme')
  const motion = readScopedAttr(origin, 'data-motion')
  if (theme) target.setAttribute('data-theme', theme)
  else target.removeAttribute('data-theme')
  if (motion) target.setAttribute('data-motion', motion)
  else target.removeAttribute('data-motion')
}

// Radix sees Escape during document capture, before a nested search field gets its keydown.
function clearSearchFirst(event: KeyboardEvent) {
  if (event.isComposing) {
    event.preventDefault()
    return
  }
  const field = event.target
  if (event.defaultPrevented || !(field instanceof HTMLInputElement) || !field.value) return
  const clear = field.closest('.ir-search')?.querySelector<HTMLButtonElement>('button.ir-close')
  if (clear && !clear.disabled) {
    event.preventDefault()
    clear.click()
  }
}

export interface TooltipProps extends LayerProps {
  side?: 'top' | 'bottom' | 'left' | 'right'
  delay?: number
}
export function Tooltip({ trigger, children, side = 'top', delay = 300, ...props }: TooltipProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <T.Provider delayDuration={delay}>
      <T.Root {...props}>
        <T.Trigger asChild ref={triggerRef}>
          {trigger}
        </T.Trigger>
        <T.Portal>
          <T.Content
            ref={(node) => {
              applyScopedContext(node, triggerRef.current)
            }}
            side={side}
            collisionPadding={16}
            sideOffset={6}
            className="iris ir-float ir-tooltip"
          >
            {children}
            <T.Arrow className="ir-arrow" />
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  )
}

export interface PopoverProps extends LayerProps {
  label: string
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'right' | 'bottom' | 'left'
}
export function Popover({ label, trigger, children, align = 'center', side, ...props }: PopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <P.Root {...props}>
      <P.Trigger asChild ref={triggerRef}>
        {trigger}
      </P.Trigger>
      <P.Portal>
        <P.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          {...directInput}
          className="iris ir-float ir-pop"
          aria-label={label}
          align={align}
          side={side}
          sideOffset={8}
          collisionPadding={16}
          onEscapeKeyDown={clearSearchFirst}
          onCloseAutoFocus={preserveNewFocus}
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  )
}

export interface Action {
  label: string
  icon?: ReactNode
  shortcut?: string
  onSelect: () => void
  disabled?: boolean
  /** Marks a choice in a menu of settings. Leave it out for plain actions. */
  checked?: boolean
  /** Color a destructive action. Say what it removes in the label. */
  danger?: boolean
  /** Draw a divider above this item. */
  divided?: boolean
}
export interface DropdownMenuProps extends Omit<LayerProps, 'children'> {
  label: string
  items: readonly Action[]
  align?: 'start' | 'center' | 'end'
}
function ActionLabel({ item, withIcon }: { item: Action; withIcon: boolean }) {
  return (
    <>
      {withIcon && (
        <span className="ir-option-icon" aria-hidden>
          {item.icon}
        </span>
      )}
      <span className="ir-option-name">{item.label}</span>
      {item.shortcut && <kbd className="ir-key">{item.shortcut}</kbd>}
    </>
  )
}
/** The same rows in a dropdown and in a context menu. */
function MenuItems({ items, parts }: { items: readonly Action[]; parts: typeof M | typeof C }) {
  // Both primitives are the same Radix menu under two names.
  const Part = parts as typeof M
  const withIcon = items.some((item) => item.icon)
  return items.map((item, i) => {
    const shared = {
      ...pressFeedback,
      className: 'ir-option',
      'data-danger': item.danger || undefined,
      textValue: item.label,
      onSelect: item.onSelect,
      disabled: item.disabled,
    }
    return (
      <Fragment key={item.label + '-' + i}>
        {i > 0 && item.divided && <Part.Separator className="ir-menu-divider" />}
        {item.checked === undefined ? (
          <Part.Item {...shared}>
            <ActionLabel item={item} withIcon={withIcon} />
          </Part.Item>
        ) : (
          <Part.CheckboxItem {...shared} checked={item.checked}>
            <ActionLabel item={item} withIcon={withIcon} />
            <Part.ItemIndicator className="ir-mark">
              <Check size={15} aria-hidden />
            </Part.ItemIndicator>
          </Part.CheckboxItem>
        )}
      </Fragment>
    )
  })
}
export function DropdownMenu({ trigger, label, items, align = 'end', ...props }: DropdownMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <M.Root modal={false} {...props}>
      <M.Trigger asChild ref={triggerRef}>
        {trigger}
      </M.Trigger>
      <M.Portal>
        <M.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          {...directInput}
          loop
          className="iris ir-float ir-dropdown"
          aria-label={label}
          aria-labelledby={undefined}
          align={align}
          sideOffset={8}
          collisionPadding={16}
          onCloseAutoFocus={preserveNewFocus}
        >
          <MenuItems items={items} parts={M} />
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}

export interface DialogProps extends Omit<LayerProps, 'trigger'> {
  trigger?: ReactElement
  title: string
  /** Context announced on entry. Leave it out when the title says enough. */
  description?: string
}
export function Dialog({ trigger, title, description, children, ...props }: DialogProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <D.Root {...props}>
      {trigger && (
        <D.Trigger asChild ref={triggerRef}>
          {trigger}
        </D.Trigger>
      )}
      <D.Portal>
        <D.Overlay
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-backdrop"
        />
        <D.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          {...directInput}
          className="iris ir-modal"
          {...(description ? {} : { 'aria-describedby': undefined })}
          onEscapeKeyDown={clearSearchFirst}
          onCloseAutoFocus={preserveNewFocus}
        >
          <D.Title className="ir-modal-title">{title}</D.Title>
          {description && <D.Description className="ir-description">{description}</D.Description>}
          {children}
          <D.Close {...pressFeedback} className="ir-close" aria-label="Close dialog">
            <X size={17} aria-hidden />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

export interface CommandAction extends Action {
  group?: string
  keywords?: string[]
}
export interface CommandMenuProps extends Omit<LayerProps, 'children' | 'trigger'> {
  trigger?: ReactElement
  label: string
  items: readonly CommandAction[]
  placeholder?: string
}
function CommandResults({ items, close }: { items: readonly CommandAction[]; close: () => void }) {
  const groups = new Map<string, CommandAction[]>()
  const withIcon = items.some((item) => item.icon)
  for (const item of items) {
    const group = item.group ?? ''
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(item)
  }
  return (
    <Command.List>
      <Command.Empty>
        <SearchX size={20} aria-hidden />
        No results found
      </Command.Empty>
      {Array.from(groups, ([group, actions]) => (
        <Command.Group key={group} heading={group || undefined}>
          {actions.map((item, i) => (
            <Command.Item
              {...pressFeedback}
              className="ir-option"
              data-danger={item.danger || undefined}
              key={group + '\0' + item.label + '\0' + i}
              value={group + ' ' + item.label}
              keywords={item.keywords}
              disabled={item.disabled}
              onSelect={() => {
                close()
                item.onSelect()
              }}
            >
              <ActionLabel item={item} withIcon={withIcon} />
              {!item.shortcut && (
                <kbd className="ir-key ir-return" aria-hidden>
                  <CornerDownLeft size={13} />
                </kbd>
              )}
            </Command.Item>
          ))}
        </Command.Group>
      ))}
    </Command.List>
  )
}
export function CommandMenu({
  trigger,
  items,
  label,
  open,
  defaultOpen,
  onOpenChange,
  placeholder = 'Search commands…',
}: CommandMenuProps) {
  const [local, setLocal] = useState(defaultOpen ?? false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  function change(next: boolean) {
    if (open === undefined) setLocal(next)
    onOpenChange?.(next)
  }
  return (
    <D.Root open={open ?? local} onOpenChange={change}>
      {trigger && (
        <D.Trigger asChild ref={triggerRef}>
          {trigger}
        </D.Trigger>
      )}
      <D.Portal>
        <D.Overlay
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-backdrop"
        />
        <D.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          {...directInput}
          className="iris ir-modal ir-commands"
          aria-describedby={undefined}
          onCloseAutoFocus={preserveNewFocus}
        >
          <D.Title className="ir-sr">{label}</D.Title>
          <Command label={label} loop>
            <div
              className="ir-query"
              {...pressFeedback}
              onClick={(event) => event.currentTarget.querySelector('input')?.focus()}
            >
              <Search size={18} aria-hidden />
              <Command.Input placeholder={placeholder} aria-label={label} />
            </div>
            <CommandResults items={items} close={() => change(false)} />
          </Command>
          {/* Enter on the close button must bypass the command list's Enter handler. */}
          <D.Close {...pressFeedback} className="ir-key">
            <span>Esc</span>
            <span className="ir-sr"> Close menu</span>
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

export interface DrawerProps extends DialogProps {
  side?: 'left' | 'right'
}
export function Drawer({ trigger, title, description, side = 'right', children, ...props }: DrawerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <D.Root {...props}>
      {trigger && (
        <D.Trigger asChild ref={triggerRef}>
          {trigger}
        </D.Trigger>
      )}
      <D.Portal>
        <D.Overlay
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-backdrop"
        />
        <D.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          {...directInput}
          data-edge={side}
          className="iris ir-modal ir-drawer"
          {...(description ? {} : { 'aria-describedby': undefined })}
          onEscapeKeyDown={clearSearchFirst}
          onCloseAutoFocus={preserveNewFocus}
        >
          <D.Title className="ir-modal-title">{title}</D.Title>
          {description && <D.Description className="ir-description">{description}</D.Description>}
          {children}
          <D.Close {...pressFeedback} aria-label="Close drawer" className="ir-close">
            <X size={17} aria-hidden />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

export interface AlertDialogProps extends Omit<LayerProps, 'children' | 'trigger'> {
  trigger?: ReactElement
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  /** Color the confirm button for an action that destroys something. */
  danger?: boolean
  onConfirm: () => void
}
export function AlertDialog({
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger,
  onConfirm,
  ...props
}: AlertDialogProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <A.Root {...props}>
      {trigger && (
        <A.Trigger asChild ref={triggerRef}>
          {trigger}
        </A.Trigger>
      )}
      <A.Portal>
        <A.Overlay
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-backdrop"
        />
        <A.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-modal"
          {...directInput}
          onCloseAutoFocus={preserveNewFocus}
        >
          <A.Title className="ir-modal-title">{title}</A.Title>
          <A.Description className="ir-description">{description}</A.Description>
          <div className="ir-confirm">
            <A.Cancel asChild>
              <Button>{cancelLabel}</Button>
            </A.Cancel>
            <A.Action asChild onClick={onConfirm}>
              <Button variant={danger ? 'danger' : 'primary'}>{confirmLabel}</Button>
            </A.Action>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  )
}

export interface ContextMenuProps {
  label: string
  children: ReactNode
  items: readonly Action[]
  onOpenChange?: (open: boolean) => void
}
export function ContextMenu({ label, children, items, onOpenChange }: ContextMenuProps) {
  const [open, setOpen] = useState(false)
  const wasOpenOnDownRef = useRef(false)
  return (
    <ContextMenuArea
      label={label}
      items={items}
      onOpenChange={(next) => {
        setOpen(next)
        onOpenChange?.(next)
      }}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        className="iris ir-context"
        {...pressFeedback}
        onPointerDown={(e) => {
          if (e.button === 0) wasOpenOnDownRef.current = open
        }}
        onClick={(e) => {
          if (e.detail && (wasOpenOnDownRef.current || open)) {
            wasOpenOnDownRef.current = false
            return
          }
          wasOpenOnDownRef.current = false
          openContextMenuAt(e.currentTarget)
        }}
        onKeyDown={(e) => {
          if (isMenuKey(e)) {
            e.preventDefault()
            openContextMenuAt(e.currentTarget)
          }
        }}
      >
        <span className="ir-contact">{children}</span>
        <span className="ir-sr"> {label}</span>
      </button>
    </ContextMenuArea>
  )
}

/** Opens the menu over any element. The element keeps its own role and focus. */
export function ContextMenuArea({
  label,
  children,
  items,
  onOpenChange,
}: Omit<ContextMenuProps, 'children'> & { children: ReactElement }) {
  const triggerRef = useRef<HTMLSpanElement>(null)
  return (
    <C.Root modal={false} onOpenChange={onOpenChange}>
      <C.Trigger asChild ref={triggerRef}>
        {children}
      </C.Trigger>
      <C.Portal>
        <C.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-float ir-dropdown"
          {...directInput}
          loop
          collisionPadding={16}
          aria-label={label}
          onCloseAutoFocus={preserveNewFocus}
        >
          <MenuItems items={items} parts={C} />
        </C.Content>
      </C.Portal>
    </C.Root>
  )
}

export interface HoverCardProps extends LayerProps {
  delay?: number
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
}
export function HoverCard({ trigger, children, delay = 220, side, align = 'center', ...props }: HoverCardProps) {
  const triggerRef = useRef<HTMLAnchorElement>(null)
  return (
    <H.Root openDelay={delay} closeDelay={120} {...props}>
      <H.Trigger asChild ref={triggerRef}>
        {trigger}
      </H.Trigger>
      <H.Portal>
        <H.Content
          ref={(node) => {
            applyScopedContext(node, triggerRef.current)
          }}
          className="iris ir-float ir-pop"
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={16}
        >
          {children}
        </H.Content>
      </H.Portal>
    </H.Root>
  )
}

export interface SplitButtonProps {
  action: Action
  items: readonly Action[]
  menuLabel?: string
  disabled?: boolean
  variant?: 'primary' | 'secondary'
}
export function SplitButton({
  action,
  items,
  menuLabel = 'More actions',
  disabled,
  variant = 'primary',
}: SplitButtonProps) {
  return (
    <div className="iris ir-split" role="group" aria-label={action.label}>
      <Button
        disabled={disabled || action.disabled}
        onClick={action.onSelect}
        variant={variant}
        title={action.shortcut ? `${action.label} (${action.shortcut})` : undefined}
      >
        {action.icon && <span className="ir-split-icon" aria-hidden>{action.icon}</span>}
        <span className="ir-cut">{action.label}</span>
      </Button>
      <DropdownMenu
        label={menuLabel}
        items={items}
        trigger={
          <Button variant={variant} aria-label={menuLabel} disabled={disabled || !items.length} size="icon">
            <ChevronDown size={16} aria-hidden />
          </Button>
        }
      />
    </div>
  )
}
