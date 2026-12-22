import { useEffect, useId, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import Info from 'lucide-react/icons/info'
import Copy from 'lucide-react/icons/copy'
import Check from 'lucide-react/icons/check'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import { ActionKey, type Tone } from './shared'

let reducedMotionQuery: MediaQueryList | null | undefined

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  if (reducedMotionQuery === undefined) {
    reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
  }
  return reducedMotionQuery?.matches ?? false
}

export interface CalloutProps {
  title: string
  children: ReactNode
  icon?: ReactNode
  action?: ReactNode
  onDismiss?: () => void
  tone?: Tone
}

export function Callout({
  title,
  children,
  icon = <Info size={16} />,
  action,
  onDismiss,
  tone,
}: CalloutProps) {
  const titleId = useId()
  return (
    <aside className="iris ir-callout" aria-labelledby={titleId} data-tone={tone}>
      {icon && (
        <span className="ir-tone" data-tone={tone} aria-hidden>
          {icon}
        </span>
      )}
      <div>
        <strong id={titleId}>{title}</strong>
        <div className="ir-muted">{children}</div>
        {action && <div className="ir-callout-action">{action}</div>}
      </div>
      {onDismiss && (
        <ActionKey aria-label={'Dismiss ' + title} onClick={onDismiss}>
          <X size={15} aria-hidden />
        </ActionKey>
      )}
    </aside>
  )
}

export interface SkeletonProps {
  loading: boolean
  children: ReactNode
  lines?: number
  avatar?: boolean
  label?: string
}

export function Skeleton({ loading, children, lines = 2, avatar = false, label = 'Loading' }: SkeletonProps) {
  const count = Number.isFinite(lines) ? Math.min(12, Math.max(1, Math.floor(lines))) : 2
  const rootRef = useRef<HTMLDivElement>(null)
  const [prevLoading, setPrevLoading] = useState(loading)
  const [handingOver, setHandingOver] = useState(false)

  if (prevLoading !== loading) {
    setPrevLoading(loading)
    setHandingOver(prevLoading && !loading)
  }

  useEffect(() => {
    if (!handingOver) return
    if (prefersReducedMotion(rootRef.current)) {
      setHandingOver(false)
      return
    }
    const timer = window.setTimeout(() => setHandingOver(false), 200)
    return () => window.clearTimeout(timer)
  }, [handingOver])

  function renderBars() {
    return (
      <>
        {avatar && <i aria-hidden />}
        <div aria-hidden>
          {Array.from({ length: count }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      </>
    )
  }

  return (
    <div ref={rootRef} className="iris ir-skeleton" aria-busy={loading}>
      {loading ? (
        <div className="ir-placeholder" role="status">
          <span className="ir-sr">{label}</span>
          {renderBars()}
        </div>
      ) : (
        <>
          <div
            className="ir-loaded"
            data-resolving={handingOver || undefined}
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget) setHandingOver(false)
            }}
          >
            {children}
          </div>
          {handingOver && (
            <div className="ir-placeholder" data-leaving="true" aria-hidden="true">
              {renderBars()}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export interface CopyFieldProps {
  value: string
  label: string
  onCopy?: (text: string) => void
  disabled?: boolean
}

export function CopyField({ value, label, onCopy, disabled = false }: CopyFieldProps) {
  const id = useId()
  const [feedback, notify] = useState<{ value: string; success: boolean; id: number } | null>(null)
  const [sweep, setSweep] = useState(0)
  const boxRef = useRef<HTMLDivElement>(null)
  const iconRef = useRef<HTMLSpanElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const onCopyRef = useRef(onCopy)
  const sequence = useRef(0)

  useEffect(() => {
    onCopyRef.current = onCopy
  }, [onCopy])

  useEffect(() => {
    notify(null)
    setSweep(0)
    return () => {
      sequence.current++
    }
  }, [value])

  useEffect(() => {
    if (!disabled) return
    sequence.current++
    notify(null)
    setSweep(0)
  }, [disabled])

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => notify(null), feedback.success ? 2100 : 3200)
    return () => window.clearTimeout(timer)
  }, [feedback])

  useEffect(() => {
    if (!sweep) return
    const timer = window.setTimeout(() => setSweep(0), 440)
    return () => window.clearTimeout(timer)
  }, [sweep])

  async function copy() {
    if (disabled || !value) return
    const seq = ++sequence.current
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      if (seq !== sequence.current) return
      field.current?.focus()
      field.current?.select()
      setSweep(0)
      notify({ value, success: false, id: seq })
      respond(boxRef.current, 'refuse')
      return
    }
    if (seq !== sequence.current) return
    notify({ value, success: true, id: seq })
    if (!prefersReducedMotion(boxRef.current)) setSweep(seq)
    respond(iconRef.current, 'pop')
    onCopyRef.current?.(value)
  }

  function pressField(event: PointerEvent<HTMLDivElement>) {
    if (disabled) return
    if (event.target instanceof Element && event.target.closest('button')) return
    pressFeedback.onPointerDownCapture(event)
  }

  function focusField(event: MouseEvent<HTMLDivElement>) {
    if (disabled || event.target !== event.currentTarget) return
    field.current?.focus()
    field.current?.select()
  }

  const state = feedback?.value === value ? feedback : null
  const copied = state?.success === true
  const failed = state?.success === false

  return (
    <div className="iris ir-field">
      <div className="ir-row">
        <label htmlFor={id} className="ir-copy-label">
          {label}
        </label>
        <span role="status" className="ir-hint ir-copy-status" data-error={failed || undefined}>
          {state && (
            <span key={state.id} className="ir-change">
              {state.success ? 'Copied' : 'Copy failed — selected'}
            </span>
          )}
        </span>
      </div>
      <div
        ref={boxRef}
        className="ir-input ir-copy-field"
        data-disabled={disabled || undefined}
        data-copied={copied || undefined}
        data-error={failed || undefined}
        onPointerDownCapture={pressField}
        onClick={focusField}
      >
        <input
          id={id}
          ref={field}
          readOnly
          disabled={disabled}
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
        />
        <ActionKey disabled={disabled || !value} aria-label={'Copy ' + label} onClick={copy}>
          <span ref={iconRef} className="ir-copy-icon">
            {copied ? <Check className="ir-change" size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          </span>
        </ActionKey>
        {sweep > 0 && (
          <span key={sweep} className="ir-copy-sheen" aria-hidden="true">
            <i onAnimationEnd={() => setSweep(0)} />
          </span>
        )}
      </div>
    </div>
  )
}
