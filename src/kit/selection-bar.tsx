import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode, type RefObject } from 'react'
import * as T from 'radix-ui/tooltip'
import X from 'lucide-react/icons/x'
import { DropdownMenu, type Action } from './overlays'
import { pressFeedback } from './press'

export interface SelectionBarAction {
  label: string
  icon?: ReactNode
  onSelect?: () => void
  /** Open a menu of choices instead of acting at once. */
  items?: readonly Action[]
  danger?: boolean
  disabled?: boolean
}

export interface SelectionBarProps {
  label: string
  count: number
  actions: readonly SelectionBarAction[]
  onClear: () => void
  open?: boolean
  noun?: string
  returnFocus?: RefObject<HTMLElement | null>
}

function findFallbackFocus(bar: HTMLElement | null): HTMLElement | null {
  const host = bar?.parentElement
  if (!host) return null
  const candidates = host.querySelectorAll<HTMLElement>(
    'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
  )
  for (const el of candidates) {
    if (!bar.contains(el)) return el
  }
  return null
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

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

function prefersReduced(node: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (node?.closest('[data-motion=reduced]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export function SelectionBar({
  label,
  count,
  actions,
  onClear,
  open,
  noun = 'selected',
  returnFocus,
}: SelectionBarProps) {
  const isOpen = open ?? count > 0
  const [visible, setVisible] = useState(isOpen)
  const [announcement, setAnnouncement] = useState('')

  const barRef = useRef<HTMLDivElement>(null)
  const lastOpenCountRef = useRef(count)
  const prevCount = useRef(count)
  const prevOpen = useRef(isOpen)
  const previousFocus = useRef<HTMLElement | null>(null)
  const hadFocusInside = useRef(false)
  const menuOpenRef = useRef(false)

  // Keep the last active count visible while the bar fades out without extra renders.
  const shownCount = isOpen ? count : lastOpenCountRef.current
  const displayCount = Number.isFinite(shownCount) ? Math.max(0, Math.round(shownCount)) : 0

  useBeforePaint(() => {
    if (isOpen) {
      lastOpenCountRef.current = count
    } else if (barRef.current) {
      delete barRef.current.dataset.interacting
    }
  }, [isOpen, count])

  useEffect(() => {
    if (isOpen) {
      setVisible(true)
      return
    }
    if (!visible) return
    if (prefersReduced(barRef.current)) {
      setVisible(false)
      return
    }
    const timer = window.setTimeout(() => setVisible(false), 120)
    return () => window.clearTimeout(timer)
  }, [isOpen, visible])

  useEffect(() => {
    if (prevCount.current === count) return
    prevCount.current = count
    setAnnouncement(noun ? `${count} ${noun}` : String(count))
  }, [count, noun])

  function restoreFocus() {
    const bar = barRef.current
    const doc = bar?.ownerDocument ?? (typeof document !== 'undefined' ? document : null)
    if (!doc) return
    const candidates = [returnFocus?.current ?? null, previousFocus.current, findFallbackFocus(bar)]
    for (const candidate of candidates) {
      if (
        candidate &&
        candidate.isConnected &&
        (!bar || !bar.contains(candidate)) &&
        !candidate.matches(':disabled, [aria-disabled=true]')
      ) {
        candidate.focus({ preventScroll: true })
        return
      }
    }
  }
  const restoreFocusRef = useRef(restoreFocus)
  restoreFocusRef.current = restoreFocus

  // If an action inside the bar closes it (e.g. Delete sets count to 0),
  // prevent focus from dropping to document.body when the bar becomes inert.
  useBeforePaint(() => {
    const wasOpen = prevOpen.current
    prevOpen.current = isOpen
    if (wasOpen && !isOpen && (hadFocusInside.current || menuOpenRef.current)) {
      hadFocusInside.current = false
      menuOpenRef.current = false
      const doc = barRef.current?.ownerDocument
      const active = doc?.activeElement
      if (!active || active === doc?.body || barRef.current?.contains(active)) {
        restoreFocusRef.current()
      }
    }
  }, [isOpen])

  function handleClear() {
    const bar = barRef.current
    const doc = bar?.ownerDocument
    if (bar && doc?.activeElement && bar.contains(doc.activeElement)) {
      hadFocusInside.current = false
      restoreFocus()
    }
    onClear()
  }

  function handleTooltipEscape() {
    const bar = barRef.current
    if (bar && bar.ownerDocument.activeElement && bar.contains(bar.ownerDocument.activeElement)) {
      handleClear()
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      event.stopPropagation()
      handleClear()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const bar = barRef.current
    if (!bar) return
    const buttons = Array.from(bar.querySelectorAll<HTMLButtonElement>('button:enabled'))
    const index = buttons.findIndex((btn) => btn === event.target)
    if (index < 0 || buttons.length < 2) return
    event.preventDefault()
    const rtl = bar.matches(':dir(rtl)')
    const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
    const next =
      event.key === 'Home'
        ? buttons[0]
        : event.key === 'End'
          ? buttons[buttons.length - 1]
          : buttons[(index + step + buttons.length) % buttons.length]
    next.focus()
  }

  return (
    <>
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      {(isOpen || visible) && (
        <div
          ref={barRef}
          role="toolbar"
          aria-label={label}
          className="iris ir-selection-bar"
          data-open={isOpen}
          inert={!isOpen}
          onPointerDownCapture={(event) => {
            if (isOpen && !event.currentTarget.hasAttribute('data-interacting')) {
              event.currentTarget.dataset.interacting = ''
            }
          }}
          onKeyDownCapture={(event) => {
            if (isOpen && !event.currentTarget.hasAttribute('data-interacting')) {
              event.currentTarget.dataset.interacting = ''
            }
          }}
          onFocusCapture={(event) => {
            hadFocusInside.current = true
            const from = event.relatedTarget
            if (from instanceof HTMLElement && !event.currentTarget.contains(from)) {
              previousFocus.current = from
            }
          }}
          onBlurCapture={(event) => {
            const next = event.relatedTarget
            if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
              hadFocusInside.current = false
            }
          }}
          onKeyDown={handleKeyDown}
        >
          <span className="ir-selection-bar-count">
            <span className="ir-selection-bar-number">{displayCount}</span>
            {noun && <span className="ir-selection-bar-noun">{noun}</span>}
          </span>
          <span className="ir-selection-bar-sep" aria-hidden="true" />
          <T.Provider delayDuration={180} skipDelayDuration={400}>
            {actions.length > 0 && (
              <>
                <div className="ir-selection-bar-actions">
                  {actions.map((action, i) => {
                    const key = action.label + '-' + i
                    const iconOnly = Boolean(action.icon)
                    const emptyMenu = action.items !== undefined && !action.items.length
                    const button = (
                      <button
                        key={key}
                        type="button"
                        {...pressFeedback}
                        className="ir-action ir-selection-bar-action"
                        aria-label={iconOnly ? action.label : undefined}
                        data-danger={action.danger || undefined}
                        data-icon-only={iconOnly || undefined}
                        disabled={action.disabled || emptyMenu}
                        onClick={action.onSelect}
                      >
                        <span>{iconOnly ? action.icon : action.label}</span>
                      </button>
                    )
                    const withMenu = (trigger: ReactElement) =>
                      action.items ? (
                        <DropdownMenu
                          key={key}
                          label={action.label}
                          align="center"
                          items={action.items}
                          onOpenChange={(next) => {
                            menuOpenRef.current = next
                          }}
                          trigger={trigger}
                        />
                      ) : (
                        trigger
                      )
                    if (!iconOnly) return withMenu(button)
                    return (
                      <T.Root key={key}>
                        {withMenu(<T.Trigger asChild>{button}</T.Trigger>)}
                        <T.Portal>
                          <T.Content
                            ref={(node) => {
                              applyScopedContext(node, barRef.current)
                            }}
                            side="top"
                            sideOffset={8}
                            collisionPadding={16}
                            className="iris ir-float ir-tooltip"
                            onEscapeKeyDown={handleTooltipEscape}
                          >
                            {action.label}
                            <T.Arrow className="ir-arrow" />
                          </T.Content>
                        </T.Portal>
                      </T.Root>
                    )
                  })}
                </div>
                <span className="ir-selection-bar-sep" aria-hidden="true" />
              </>
            )}
            <T.Root>
              <T.Trigger asChild>
                <button
                  type="button"
                  {...pressFeedback}
                  className="ir-action ir-selection-bar-clear"
                  aria-label="Clear selection"
                  onClick={handleClear}
                >
                  <span>
                    <X size={15} aria-hidden="true" />
                  </span>
                </button>
              </T.Trigger>
              <T.Portal>
                <T.Content
                  ref={(node) => {
                    applyScopedContext(node, barRef.current)
                  }}
                  side="top"
                  sideOffset={8}
                  collisionPadding={16}
                  className="iris ir-float ir-tooltip"
                  onEscapeKeyDown={handleTooltipEscape}
                >
                  Clear selection
                  <T.Arrow className="ir-arrow" />
                </T.Content>
              </T.Portal>
            </T.Root>
          </T.Provider>
        </div>
      )}
    </>
  )
}
