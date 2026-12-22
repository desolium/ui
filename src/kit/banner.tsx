import {
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import CircleAlert from 'lucide-react/icons/circle-alert'
import CircleCheck from 'lucide-react/icons/circle-check'
import Info from 'lucide-react/icons/info'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import X from 'lucide-react/icons/x'
import { fromPointer, pressFeedback } from './press'
import type { Tone } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface BannerAction {
  label: string
  onClick: () => void
  disabled?: boolean
}

export interface BannerProps {
  title: string
  children?: ReactNode
  tone?: Tone
  icon?: ReactNode
  action?: BannerAction | ReactNode
  dismissible?: boolean
  onDismiss?: () => void
  dismissLabel?: string
  live?: 'polite' | 'assertive' | 'off'
}

function isBannerAction(action: BannerAction | ReactNode): action is BannerAction {
  return (
    typeof action === 'object' &&
    action !== null &&
    !isValidElement(action) &&
    'label' in action &&
    typeof (action as BannerAction).label === 'string' &&
    'onClick' in action &&
    typeof (action as BannerAction).onClick === 'function'
  )
}

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isVisibleFocusable(el: HTMLElement) {
  if (el.closest('[inert], [hidden], [aria-hidden="true"]')) return false
  if (el.getAttribute('aria-disabled') === 'true') return false
  if (el.getClientRects().length === 0) return false
  return window.getComputedStyle(el).visibility !== 'hidden'
}

function isTextEntry(el: HTMLElement) {
  if (el.isContentEditable) return true
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) {
    return !['button', 'submit', 'reset', 'checkbox', 'radio'].includes(el.type)
  }
  return false
}

function findFallbackFocus(banner: HTMLElement | null): HTMLElement | null {
  if (!banner) return null
  let host = banner.parentElement
  for (let depth = 0; depth < 3 && host; depth++) {
    const candidates = host.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
    let before: HTMLElement | null = null
    for (const candidate of candidates) {
      if (banner.contains(candidate)) continue
      if (!isVisibleFocusable(candidate)) continue
      if (banner.compareDocumentPosition(candidate) & Node.DOCUMENT_POSITION_FOLLOWING) {
        return candidate
      }
      before = candidate
    }
    if (before) return before
    host = host.parentElement
  }
  return null
}

function moveFocusSafely(target: HTMLElement | null, wasPointer: boolean) {
  if (!target || !target.isConnected) return
  if (wasPointer) {
    if (isTextEntry(target)) return
    fromPointer(target)
  }
  target.focus({ preventScroll: true })
}

function defaultIcon(tone?: Tone) {
  switch (tone) {
    case 'positive':
      return <CircleCheck size={16} />
    case 'caution':
      return <TriangleAlert size={16} />
    case 'critical':
      return <CircleAlert size={16} />
    default:
      return <Info size={16} />
  }
}

export function Banner({
  title,
  children,
  tone,
  icon,
  action,
  dismissible,
  onDismiss,
  dismissLabel,
  live = 'polite',
}: BannerProps) {
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const actionBtnRef = useRef<HTMLButtonElement>(null)
  const dismissBtnRef = useRef<HTMLButtonElement>(null)
  const onDismissRef = useRef(onDismiss)
  const exitTimerRef = useRef(0)
  const actionActivatedRef = useRef<{ wasPointer: boolean } | null>(null)

  const [closing, setClosing] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [titleState, setTitleState] = useState({ title, changes: 0 })

  if (titleState.title !== title) {
    setTitleState({ title, changes: titleState.changes + 1 })
  }

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), [])

  const canDismiss = dismissible !== undefined ? dismissible : Boolean(onDismiss)
  const resolvedIcon = icon === undefined ? defaultIcon(tone) : icon
  const hasChildren =
    children !== undefined && children !== null && children !== false && children !== ''
  const hasAction = action !== undefined && action !== null && action !== false

  // If the built-in action button disappears after activation, keep focus inside the banner or nearby.
  useBeforePaint(() => {
    const activated = actionActivatedRef.current
    if (!activated) return
    actionActivatedRef.current = null
    if (hasAction || dismissed || closing) return
    const doc = rootRef.current?.ownerDocument
    if (doc && doc.activeElement !== doc.body) return
    const target = dismissBtnRef.current ?? findFallbackFocus(rootRef.current)
    moveFocusSafely(target, activated.wasPointer)
  }, [hasAction, dismissed, closing])

  if (dismissed) return null

  function handleActionClick(onClick: () => void) {
    const btn = actionBtnRef.current
    const doc = btn?.ownerDocument
    if (btn && doc?.activeElement === btn) {
      actionActivatedRef.current = { wasPointer: btn.hasAttribute('data-ir-pointer') }
    } else {
      actionActivatedRef.current = null
    }
    onClick()
  }

  function handleDismiss() {
    if (closing) return
    const banner = rootRef.current
    const doc = banner?.ownerDocument
    const activeEl = doc?.activeElement instanceof HTMLElement ? doc.activeElement : null
    const hadFocus = Boolean(banner && activeEl && banner.contains(activeEl))
    const wasPointer = Boolean(activeEl?.hasAttribute('data-ir-pointer'))
    const fallback = hadFocus ? findFallbackFocus(banner) : null

    onDismissRef.current?.()

    if (hadFocus) {
      const currentActive = doc?.activeElement
      const focusMoved = Boolean(
        currentActive &&
          currentActive !== doc?.body &&
          (!banner || !banner.contains(currentActive))
      )
      if (!focusMoved) {
        moveFocusSafely(fallback, wasPointer)
      }
    }

    if (prefersReducedMotion(banner)) {
      setDismissed(true)
      return
    }

    setClosing(true)
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = 0
      setClosing(false)
      setDismissed(true)
    }, 120)
  }

  const liveRole = live === 'assertive' ? 'alert' : live === 'polite' ? 'status' : undefined

  return (
    <div
      ref={rootRef}
      className="iris ir-banner-shell"
      role="region"
      aria-labelledby={titleId}
      data-closing={closing || undefined}
      inert={closing || undefined}
    >
      <div className="ir-banner" data-tone={tone}>
        {resolvedIcon && (
          <span className="ir-banner-icon ir-tone" data-tone={tone} aria-hidden="true">
            {resolvedIcon}
          </span>
        )}

        <div
          className="ir-banner-copy"
          role={liveRole}
          aria-live={live === 'off' ? undefined : live}
          aria-atomic={live === 'off' ? undefined : 'true'}
        >
          <strong
            id={titleId}
            key={titleState.changes}
            className="ir-banner-title"
            data-changed={titleState.changes > 0 || undefined}
          >
            {title}
          </strong>
          {hasChildren && <span className="ir-banner-body">{children}</span>}
        </div>

        {(hasAction || canDismiss) && (
          <div className="ir-banner-actions">
            {hasAction &&
              (isBannerAction(action) ? (
                <button
                  ref={actionBtnRef}
                  type="button"
                  {...pressFeedback}
                  className="ir-banner-action"
                  disabled={action.disabled}
                  onClick={() => handleActionClick(action.onClick)}
                >
                  <span className="ir-contact">{action.label}</span>
                </button>
              ) : (
                <span className="ir-banner-slot">{action}</span>
              ))}
            {canDismiss && (
              <button
                ref={dismissBtnRef}
                type="button"
                {...pressFeedback}
                className="ir-close ir-banner-dismiss"
                aria-label={dismissLabel ?? `Dismiss ${title}`}
                disabled={closing}
                onClick={handleDismiss}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
