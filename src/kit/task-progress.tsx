import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import ChevronDown from 'lucide-react/icons/chevron-down'
import CircleCheck from 'lucide-react/icons/circle-check'
import CircleX from 'lucide-react/icons/circle-x'
import Clock3 from 'lucide-react/icons/clock-3'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp } from './shared'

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
  const [animated, setAnimated] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const isOpen = collapsible ? (open ?? localOpen) : true

  const readyCount = steps.filter((step) => step.status === 'ready').length
  const failedStep = steps.find((step) => step.status === 'failed')
  const buildingStep = steps.find((step) => step.status === 'building')
  const allReady = steps.length > 0 && readyCount === steps.length

  const overallStatus: TaskStepStatus = failedStep
    ? 'failed'
    : allReady
      ? 'ready'
      : buildingStep
        ? 'building'
        : 'queued'

  const pct =
    value !== undefined && Number.isFinite(value)
      ? Math.round(clamp(value, 0, 100))
      : steps.length > 0
        ? Math.round((readyCount / steps.length) * 100)
        : 0

  const readoutRef = useRef<HTMLSpanElement>(null)
  const prevStatusRef = useRef<TaskStepStatus>(overallStatus)
  const [statusChanges, setStatusChanges] = useState({ status: overallStatus, changes: 0 })

  if (statusChanges.status !== overallStatus) {
    setStatusChanges({ status: overallStatus, changes: statusChanges.changes + 1 })
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAnimated(true))
    return () => window.cancelAnimationFrame(frame)
  }, [])

  // Announce once on transition to completion or failure; stay silent on initial mount and percentage ticks.
  useEffect(() => {
    const previous = prevStatusRef.current
    prevStatusRef.current = overallStatus
    if (previous === overallStatus) return

    if (overallStatus === 'ready') {
      setAnnouncement(`${title} complete.`)
      respond(readoutRef.current, 'pop')
    } else if (overallStatus === 'failed') {
      setAnnouncement(failedStep ? `${title} failed: ${failedStep.label}.` : `${title} failed.`)
    } else {
      setAnnouncement('')
    }
  }, [overallStatus, title, failedStep])

  function toggleOpen() {
    if (!collapsible) return
    const next = !isOpen
    if (open === undefined) setLocalOpen(next)
    onOpenChange?.(next)
  }

  const OverallIcon = statusMeta[overallStatus].Icon
  const hasDetail = detail !== undefined && detail !== null && detail !== false
  const showCancel = Boolean(onCancel) && (overallStatus === 'building' || overallStatus === 'queued')
  const showRetry = Boolean(onRetry) && overallStatus === 'failed'
  const showFoot = showCancel || showRetry

  const progressText =
    steps.length > 0
      ? `${pct}%, ${readyCount} of ${steps.length} steps complete`
      : `${pct}%`

  return (
    <section
      className="iris ir-task-progress"
      aria-labelledby={titleId}
      data-status={overallStatus}
      data-animated={animated || undefined}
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
            <ol id={listId} className="ir-task-progress-steps" aria-label={`${title} steps`}>
              {steps.map((step) => {
                const { Icon, label: statusLabel } = statusMeta[step.status]
                return (
                  <li key={step.id} className="ir-task-progress-step" data-status={step.status}>
                    <span className="ir-task-progress-step-icon" data-status={step.status} aria-hidden="true">
                      <Icon size={15} />
                    </span>
                    <div className="ir-task-progress-step-copy">
                      <span className="ir-task-progress-step-label">{step.label}</span>
                      {step.detail && (
                        <span className="ir-task-progress-step-detail">{step.detail}</span>
                      )}
                    </div>
                    <div className="ir-task-progress-step-meta">
                      {step.duration && (
                        <span className="ir-value ir-task-progress-duration">{step.duration}</span>
                      )}
                      <span className="ir-task-progress-step-state">{statusLabel}</span>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      )}

      {showFoot && (
        <div className="ir-task-progress-foot">
          {showCancel && (
            <button
              type="button"
              {...pressFeedback}
              className="ir-task-progress-btn"
              onClick={onCancel}
            >
              <span className="ir-contact">{cancelLabel}</span>
            </button>
          )}
          {showRetry && (
            <button
              type="button"
              {...pressFeedback}
              className="ir-task-progress-btn"
              data-variant="primary"
              onClick={onRetry}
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
