import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import ChevronDown from 'lucide-react/icons/chevron-down'
import CircleCheck from 'lucide-react/icons/circle-check'
import CircleX from 'lucide-react/icons/circle-x'
import Clock3 from 'lucide-react/icons/clock-3'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { clamp } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export type TaskStepStatus = 'ready' | 'building' | 'failed' | 'queued'

export interface TaskStep {
  id: string
  label: string
  status: TaskStepStatus
  detail?: string
  duration?: string
}

export interface TaskProgressProps {
  title: string
  steps: readonly TaskStep[]
  value?: number
  detail?: ReactNode
  collapsible?: boolean
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onCancel?: () => void
  onRetry?: () => void
  cancelLabel?: string
  retryLabel?: string
}

function BuildMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" strokeDasharray="8 5 33 14" transform="rotate(-74 12 12)" />
    </svg>
  )
}

const statusMeta: Record<TaskStepStatus, { label: string; Icon: typeof CircleCheck | typeof BuildMark }> = {
  ready: { label: 'Ready', Icon: CircleCheck },
  building: { label: 'Building', Icon: BuildMark },
  failed: { label: 'Failed', Icon: CircleX },
  queued: { label: 'Queued', Icon: Clock3 },
}

const TaskStepRow = memo(function TaskStepRow({
  label,
  status,
  detail,
  duration,
}: Omit<TaskStep, 'id'>) {
  const { Icon, label: statusLabel } = statusMeta[status]
  return (
    <li className="ir-task-progress-step" data-status={status}>
      <span className="ir-task-progress-step-icon" data-status={status} aria-hidden="true">
        <Icon size={15} />
      </span>
      <div className="ir-task-progress-step-copy">
        <span className="ir-task-progress-step-label">{label}</span>
        {detail && <span className="ir-task-progress-step-detail">{detail}</span>}
      </div>
      <div className="ir-task-progress-step-meta">
        {duration && <span className="ir-value ir-task-progress-duration">{duration}</span>}
        <span className="ir-task-progress-step-state">{statusLabel}</span>
      </div>
    </li>
  )
})

const TaskStepList = memo(function TaskStepList({
  id,
  title,
  steps,
}: {
  id: string
  title: string
  steps: readonly TaskStep[]
}) {
  return (
    <ol id={id} className="ir-task-progress-steps" aria-label={`${title} steps`}>
      {steps.map((step) => (
        <TaskStepRow
          key={step.id}
          label={step.label}
          status={step.status}
          detail={step.detail}
          duration={step.duration}
        />
      ))}
    </ol>
  )
})

export function TaskProgress({
  title,
  steps,
  value,
  detail,
  collapsible = true,
  open,
  defaultOpen = true,
  onOpenChange,
  onCancel,
  onRetry,
  cancelLabel = 'Cancel',
  retryLabel = 'Retry',
}: TaskProgressProps) {
  const baseId = useId()
  const titleId = `${baseId}-title`
  const listId = `${baseId}-steps`

  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const [announcement, setAnnouncement] = useState('')
  const [spinPaused, setSpinPaused] = useState(false)

  const rootRef = useRef<HTMLElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const toggleBtnRef = useRef<HTMLButtonElement>(null)
  const cancelBtnRef = useRef<HTMLButtonElement>(null)
  const retryBtnRef = useRef<HTMLButtonElement>(null)
  const footActivatedRef = useRef<{ kind: 'cancel' | 'retry'; wasPointer: boolean } | null>(null)

  const isOpen = collapsible ? (open ?? localOpen) : true

  const summary = useMemo(() => {
    let readyCount = 0
    let failedLabel: string | undefined
    let hasBuilding = false
    for (const step of steps) {
      if (step.status === 'ready') readyCount++
      else if (step.status === 'failed' && failedLabel === undefined) failedLabel = step.label
      else if (step.status === 'building') hasBuilding = true
    }
    const allReady = steps.length > 0 && readyCount === steps.length
    return { readyCount, failedLabel, hasBuilding, allReady }
  }, [steps])

  const { readyCount, failedLabel, hasBuilding, allReady } = summary
  const hasExplicitValue = value !== undefined && Number.isFinite(value)
  const pct = hasExplicitValue
    ? Math.round(clamp(value, 0, 100))
    : steps.length > 0
      ? Math.round((readyCount / steps.length) * 100)
      : 0

  const overallStatus: TaskStepStatus =
    failedLabel !== undefined
      ? 'failed'
      : allReady
        ? 'ready'
        : hasBuilding
          ? 'building'
          : steps.length === 0 && hasExplicitValue
            ? pct >= 100
              ? 'ready'
              : pct > 0
                ? 'building'
                : 'queued'
            : 'queued'

  const prevStatusRef = useRef<TaskStepStatus>(overallStatus)
  const [statusChanges, setStatusChanges] = useState({ status: overallStatus, changes: 0 })

  if (statusChanges.status !== overallStatus) {
    setStatusChanges({ status: overallStatus, changes: statusChanges.changes + 1 })
  }

  // Pause the active ring spinner whenever the card is offscreen or the tab is hidden.
  const hasActiveSpinner = overallStatus === 'building' || (isOpen && hasBuilding)
  useEffect(() => {
    if (!hasActiveSpinner) {
      setSpinPaused(false)
      return
    }
    const node = rootRef.current
    let onscreen = true
    let hidden = typeof document !== 'undefined' ? document.hidden : false
    const sync = () => setSpinPaused(!onscreen || hidden)
    sync()

    const onVisibility = () => {
      hidden = document.hidden
      sync()
    }
    document.addEventListener('visibilitychange', onVisibility)

    let observer: IntersectionObserver | null = null
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1]
          if (!entry) return
          onscreen = entry.isIntersecting
          sync()
        },
        { threshold: 0 }
      )
      observer.observe(node)
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      observer?.disconnect()
    }
  }, [hasActiveSpinner])

  // Announce once on transition to completion or failure; stay silent on initial mount and percentage ticks.
  useEffect(() => {
    const previous = prevStatusRef.current
    prevStatusRef.current = overallStatus
    if (previous === overallStatus) return

    if (overallStatus === 'ready') {
      setAnnouncement(`${title} complete.`)
      respond(readoutRef.current, 'pop')
    } else if (overallStatus === 'failed') {
      setAnnouncement(failedLabel ? `${title} failed: ${failedLabel}.` : `${title} failed.`)
    } else {
      setAnnouncement('')
    }
  }, [overallStatus, title, failedLabel])

  const OverallIcon = statusMeta[overallStatus].Icon
  const hasDetail = detail !== undefined && detail !== null && detail !== false && detail !== ''
  const showCancel = Boolean(onCancel) && (overallStatus === 'building' || overallStatus === 'queued')
  const showRetry = Boolean(onRetry) && overallStatus === 'failed'
  const showFoot = showCancel || showRetry
  const headOnly = !showFoot && (steps.length === 0 || !isOpen)

  // Preserve keyboard focus when Cancel swaps to Retry (or vice versa) or the footer closes.
  useBeforePaint(() => {
    const activated = footActivatedRef.current
    if (!activated) return
    footActivatedRef.current = null
    const stillPresent = activated.kind === 'cancel' ? showCancel : showRetry
    if (stillPresent) return
    const doc = rootRef.current?.ownerDocument
    if (doc && doc.activeElement !== doc.body) return
    const nextTarget =
      activated.kind === 'cancel'
        ? retryBtnRef.current ?? toggleBtnRef.current
        : cancelBtnRef.current ?? toggleBtnRef.current
    if (!nextTarget) return
    if (activated.wasPointer) fromPointer(nextTarget)
    nextTarget.focus({ preventScroll: true })
  }, [showCancel, showRetry])

  function toggleOpen() {
    if (!collapsible) return
    const next = !isOpen
    if (open === undefined) setLocalOpen(next)
    onOpenChange?.(next)
  }

  function handleFootClick(kind: 'cancel' | 'retry', handler?: () => void) {
    const btn = kind === 'cancel' ? cancelBtnRef.current : retryBtnRef.current
    const doc = btn?.ownerDocument
    if (btn && doc?.activeElement === btn) {
      footActivatedRef.current = { kind, wasPointer: btn.hasAttribute('data-ir-pointer') }
    } else {
      footActivatedRef.current = null
    }
    handler?.()
  }

  const progressText =
    steps.length > 0
      ? `${pct}%, ${readyCount} of ${steps.length} steps complete`
      : `${pct}%`

  return (
    <section
      ref={rootRef}
      className="iris ir-task-progress"
      aria-labelledby={titleId}
      data-status={overallStatus}
      data-paused={spinPaused || undefined}
      data-head-only={headOnly || undefined}
    >
      <div className="ir-task-progress-head">
        <div className="ir-task-progress-top">
          <div className="ir-task-progress-heading">
            <span
              key={statusChanges.changes}
              className="ir-task-progress-mark"
              data-status={overallStatus}
              data-changed={statusChanges.changes > 0 || undefined}
              aria-hidden="true"
            >
              <OverallIcon size={16} />
            </span>
            <div className="ir-task-progress-copy">
              <strong id={titleId} className="ir-task-progress-title">
                {title}
              </strong>
              {hasDetail && <span className="ir-task-progress-detail">{detail}</span>}
            </div>
          </div>

          <div className="ir-task-progress-meta">
            <span ref={readoutRef} className="ir-value ir-task-progress-readout">
              {steps.length > 0 && (
                <span className="ir-task-progress-fraction">
                  {readyCount}/{steps.length}
                </span>
              )}
              <span className="ir-task-progress-pct">{pct}%</span>
            </span>
            {collapsible && steps.length > 0 && (
              <button
                ref={toggleBtnRef}
                type="button"
                {...pressFeedback}
                className="ir-task-progress-toggle"
                aria-expanded={isOpen}
                aria-controls={listId}
                aria-label={isOpen ? 'Hide steps' : 'Show steps'}
                data-open={isOpen || undefined}
                onClick={toggleOpen}
              >
                <span className="ir-contact">
                  <ChevronDown size={15} aria-hidden="true" />
                </span>
              </button>
            )}
          </div>
        </div>

        <div
          className="ir-task-progress-track"
          role="progressbar"
          aria-labelledby={titleId}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={progressText}
          style={{ '--ir-task-pct': pct / 100 } as CSSProperties}
        >
          <span className="ir-task-progress-fill" aria-hidden="true" />
        </div>
      </div>

      {steps.length > 0 && (
        <div
          className="ir-task-progress-collapse"
          data-open={isOpen || undefined}
          inert={!isOpen || undefined}
        >
          <div className="ir-task-progress-clip">
            <TaskStepList id={listId} title={title} steps={steps} />
          </div>
        </div>
      )}

      {showFoot && (
        <div className="ir-task-progress-foot">
          {showCancel && (
            <button
              ref={cancelBtnRef}
              type="button"
              {...pressFeedback}
              className="ir-task-progress-btn"
              onClick={() => handleFootClick('cancel', onCancel)}
            >
              <span className="ir-contact">{cancelLabel}</span>
            </button>
          )}
          {showRetry && (
            <button
              ref={retryBtnRef}
              type="button"
              {...pressFeedback}
              className="ir-task-progress-btn"
              data-variant="primary"
              onClick={() => handleFootClick('retry', onRetry)}
            >
              <span className="ir-contact">
                <RotateCcw size={14} aria-hidden="true" />
                <span>{retryLabel}</span>
              </span>
            </button>
          )}
        </div>
      )}

      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </section>
  )
}
