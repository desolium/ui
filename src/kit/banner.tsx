import {
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import CircleAlert from 'lucide-react/icons/circle-alert'
import CircleCheck from 'lucide-react/icons/circle-check'
import Info from 'lucide-react/icons/info'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import type { Tone } from './shared'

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

function findFallbackFocus(banner: HTMLElement | null): HTMLElement | null {
  let host = banner?.parentElement ?? null
  for (let depth = 0; depth < 3 && host; depth++) {
    const candidates = host.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
    for (const candidate of candidates) {
      if (banner && banner.contains(candidate)) continue
      if (candidate.closest('[inert]')) continue
      return candidate
    }
    host = host.parentElement
  }
  return null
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
  const onDismissRef = useRef(onDismiss)
  const exitTimerRef = useRef(0)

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

  if (dismissed) return null

  const canDismiss = dismissible !== undefined ? dismissible : Boolean(onDismiss)
  const resolvedIcon = icon === undefined ? defaultIcon(tone) : icon
  const hasChildren = children !== undefined && children !== null && children !== false
  const hasAction = action !== undefined && action !== null && action !== false

  function handleDismiss() {
    if (closing) return
    const banner = rootRef.current
    const doc = banner?.ownerDocument
    const hadFocus = Boolean(banner && doc?.activeElement && banner.contains(doc.activeElement))

    if (prefersReducedMotion(banner)) {
      if (hadFocus) {
        findFallbackFocus(banner)?.focus({ preventScroll: true })
      }
      setDismissed(true)
      onDismissRef.current?.()
      return
    }

    if (hadFocus) {
      findFallbackFocus(banner)?.focus({ preventScroll: true })
    }

    setClosing(true)
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = 0
      setClosing(false)
      setDismissed(true)
      onDismissRef.current?.()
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
      <div className="ir-banner-clip">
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
              className={titleState.changes > 0 ? 'ir-banner-title ir-change' : 'ir-banner-title'}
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
                    type="button"
                    {...pressFeedback}
                    className="ir-banner-action"
                    disabled={action.disabled}
                    onClick={action.onClick}
                  >
                    <span className="ir-contact">{action.label}</span>
                  </button>
                ) : (
                  <span className="ir-banner-slot">{action}</span>
                ))}
              {canDismiss && (
                <button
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
    </div>
  )
}
