import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from 'react'
import { flushSync } from 'react-dom'
import * as Bar from 'radix-ui/menubar'
import Check from 'lucide-react/icons/check'
import ChevronRight from 'lucide-react/icons/chevron-right'
import { pressFeedback } from './press'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export type MenubarItem =
  | {
      label: string
      icon?: ReactNode
      shortcut?: string
      disabled?: boolean
      danger?: boolean
      checked?: boolean
      onSelect?: () => void
      items?: readonly MenubarItem[]
    }
  | { separator: true }

export interface MenubarMenu {
  label: string
  items: readonly MenubarItem[]
  disabled?: boolean
}

export interface MenubarProps {
  label: string
  menus: readonly MenubarMenu[]
}

function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}
const directInput = {
  onPointerDownCapture: finishEntry,
  onKeyDownCapture: finishEntry,
  onInputCapture: finishEntry,
}

function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) event.preventDefault()
}

function readScopedAttr(el: Element | null | undefined, attr: string) {
  if (!el) return null
  const host = el.closest(`[${attr}]`)
  const doc = el.ownerDocument
  if (!host || host === doc.documentElement || host === doc.body) return null
  return host.getAttribute(attr)
}

const scopedNodes = new WeakMap<HTMLElement, Element | null>()

function setAttrIfChanged(target: HTMLElement, attr: string, value: string | null) {
  if (value) {
    if (target.getAttribute(attr) !== value) target.setAttribute(attr, value)
  } else if (target.hasAttribute(attr)) {
    target.removeAttribute(attr)
  }
}

function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const key = source ?? null
  if (scopedNodes.has(target) && scopedNodes.get(target) === key) return
  scopedNodes.set(target, key)
  setAttrIfChanged(target, 'data-theme', readScopedAttr(source, 'data-theme'))
  setAttrIfChanged(target, 'data-motion', readScopedAttr(source, 'data-motion'))
}

function readDir(el: HTMLElement | null): 'ltr' | 'rtl' {
  return el?.parentElement?.matches(':dir(rtl)') ? 'rtl' : 'ltr'
}

function MenuEntries({
  items,
  rootRef,
}: {
  items: readonly MenubarItem[]
  rootRef: RefObject<HTMLDivElement | null>
}) {
  const withLead = items.some(
    (entry) => !('separator' in entry) && (Boolean(entry.icon) || entry.checked !== undefined)
  )
  return (
    <>
      {items.map((item, i) => {
        if ('separator' in item) return <Bar.Separator key={'sep-' + i} className="ir-menubar-sep" />
        const key = item.label + '-' + i
        if (item.items) {
          return (
            <Bar.Sub key={key}>
              <Bar.SubTrigger
                {...pressFeedback}
                className="ir-option ir-menubar-item ir-menubar-sub"
                textValue={item.label}
                disabled={item.disabled || !item.items.length}
                data-danger={item.danger || undefined}
              >
                {withLead && (
                  <span className="ir-option-icon" aria-hidden>
                    {item.icon}
                  </span>
                )}
                <span className="ir-option-name">{item.label}</span>
                <ChevronRight size={14} className="ir-menubar-chevron" aria-hidden />
              </Bar.SubTrigger>
              <Bar.Portal>
                <Bar.SubContent
                  ref={(node) => {
                    applyScopedContext(node, rootRef.current)
                  }}
                  {...directInput}
                  loop
                  className="iris ir-float ir-dropdown ir-menubar-content"
                  sideOffset={13}
                  alignOffset={-4}
                  collisionPadding={16}
                >
                  <MenuEntries items={item.items} rootRef={rootRef} />
                </Bar.SubContent>
              </Bar.Portal>
            </Bar.Sub>
          )
        }
        if (item.checked !== undefined) {
          return (
            <Bar.CheckboxItem
              key={key}
              {...pressFeedback}
              className="ir-option ir-menubar-item"
              textValue={item.label}
              checked={item.checked}
              disabled={item.disabled}
              data-danger={item.danger || undefined}
              onSelect={item.onSelect}
            >
              <span className="ir-option-icon" aria-hidden>
                <Bar.ItemIndicator className="ir-menubar-check">
                  <Check size={14} />
                </Bar.ItemIndicator>
              </span>
              {item.icon && (
                <span className="ir-option-icon" aria-hidden>
                  {item.icon}
                </span>
              )}
              <span className="ir-option-name">{item.label}</span>
              {item.shortcut && <kbd className="ir-key">{item.shortcut}</kbd>}
            </Bar.CheckboxItem>
          )
        }
        return (
          <Bar.Item
            key={key}
            {...pressFeedback}
            className="ir-option ir-menubar-item"
            textValue={item.label}
            disabled={item.disabled}
            data-danger={item.danger || undefined}
            onSelect={item.onSelect}
          >
            {withLead && (
              <span className="ir-option-icon" aria-hidden>
                {item.icon}
              </span>
            )}
            <span className="ir-option-name">{item.label}</span>
            {item.shortcut && <kbd className="ir-key">{item.shortcut}</kbd>}
          </Bar.Item>
        )
      })}
    </>
  )
}

export function Menubar({ label, menus = [] }: MenubarProps) {
  const root = useRef<HTMLDivElement>(null)
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr')
  const syncDir = () => {
    const next = readDir(root.current)
    setDir((prev) => (prev === next ? prev : next))
  }
  useBeforePaint(syncDir, [])
  if (!menus.length) return null

  return (
    <Bar.Root
      ref={root}
      dir={dir}
      loop
      aria-label={label}
      className="iris ir-menubar"
      onFocusCapture={syncDir}
      onPointerDownCapture={syncDir}
      onKeyDownCapture={() => {
        const next = readDir(root.current)
        if (next !== dir) flushSync(() => setDir(next))
      }}
    >
      {menus.map((menu, i) => (
        <Bar.Menu key={menu.label + '-' + i} value={menu.label + '-' + i}>
          <Bar.Trigger
            ref={(node) => {
              triggerRefs.current[i] = node
            }}
            {...pressFeedback}
            className="ir-menubar-trigger"
            disabled={menu.disabled || !menu.items.length}
          >
            <span>{menu.label}</span>
          </Bar.Trigger>
          <Bar.Portal>
            <Bar.Content
              ref={(node) => {
                applyScopedContext(node, root.current)
              }}
              {...directInput}
              loop
              className="iris ir-float ir-dropdown ir-menubar-content"
              align="start"
              sideOffset={8}
              alignOffset={-4}
              collisionPadding={16}
              onEscapeKeyDown={(event) => {
                if (event.defaultPrevented) return
                const trigger = triggerRefs.current[i]
                if (trigger && trigger.isConnected && !trigger.disabled) {
                  trigger.focus({ preventScroll: true })
                }
              }}
              onCloseAutoFocus={preserveNewFocus}
            >
              <MenuEntries items={menu.items} rootRef={root} />
            </Bar.Content>
          </Bar.Portal>
        </Bar.Menu>
      ))}
    </Bar.Root>
  )
}
