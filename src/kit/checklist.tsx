import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import * as CheckboxBase from 'radix-ui/checkbox'
import ChevronRight from 'lucide-react/icons/chevron-right'
import CircleCheck from 'lucide-react/icons/circle-check'
import Eye from 'lucide-react/icons/eye'
import EyeOff from 'lucide-react/icons/eye-off'
import { pressFeedback } from './press'
import { respond } from './respond'
import { useValue } from './shared'

export interface ChecklistAction {
  label: string
  onClick: () => void
  disabled?: boolean
}

export interface ChecklistItem {
  id: string
  label: string
  description?: string
  done?: boolean
  optional?: boolean
  disabled?: boolean
  action?: ChecklistAction
}

export interface ChecklistProps {
  title: string
  items: readonly ChecklistItem[]
  onToggle?: (id: string, done: boolean) => void
  description?: string
  defaultExpanded?: readonly string[]
  showHideCompleted?: boolean
  hideCompleted?: boolean
  defaultHideCompleted?: boolean
  onHideCompletedChange?: (hidden: boolean) => void
  plain?: boolean
}

export function Checklist({
  title,
  items,
  onToggle,
  description,
  defaultExpanded,
  showHideCompleted = true,
  hideCompleted,
  defaultHideCompleted = false,
  onHideCompletedChange,
  plain,
}: ChecklistProps) {
  const baseId = useId()
  const titleId = `${baseId}-title`
  const controlled = onToggle !== undefined

  const [localDone, setLocalDone] = useState<ReadonlyMap<string, boolean>>(() => {
    const map = new Map<string, boolean>()
    for (const item of items) map.set(item.id, Boolean(item.done))
    return map
  })
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(defaultExpanded ?? [])
  )
  const [hideDone, setHideDone] = useValue(
    {
      value: hideCompleted,
      defaultValue: defaultHideCompleted,
      onValueChange: onHideCompletedChange,
    },
    false
  )
  const [animated, setAnimated] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const counterRef = useRef<HTMLSpanElement>(null)
  const boxRefs = useRef(new Map<string, HTMLButtonElement>())
  const pendingPopRef = useRef<string | null>(null)
  const pendingTimerRef = useRef(0)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAnimated(true))
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(pendingTimerRef.current)
    }
  }, [])

  function isItemDone(item: ChecklistItem) {
    if (controlled) return Boolean(item.done)
    const stored = localDone.get(item.id)
    return stored !== undefined ? stored : Boolean(item.done)
  }

  const totalCount = items.length
  const doneCount = items.filter(isItemDone).length
  const requiredItems = items.filter((item) => !item.optional)
  const effectiveRequired = requiredItems.length > 0 ? requiredItems : items
  const allRequiredDone =
    effectiveRequired.length > 0 && effectiveRequired.every((item) => isItemDone(item))
  const progress = totalCount > 0 ? doneCount / totalCount : 0

  // Pop the check mark when a controlled toggle commits to done=true.
  useEffect(() => {
    if (!controlled || !pendingPopRef.current) return
    const targetId = pendingPopRef.current
    const match = items.find((item) => item.id === targetId)
    if (match?.done) {
      pendingPopRef.current = null
      window.clearTimeout(pendingTimerRef.current)
      respond(boxRefs.current.get(targetId), 'pop')
    }
  }, [controlled, items])

  // Announce once when transitioning to all required steps complete (never on mount).
  const prevAllRequiredDoneRef = useRef(allRequiredDone)
  useEffect(() => {
    const prev = prevAllRequiredDoneRef.current
    prevAllRequiredDoneRef.current = allRequiredDone
    if (!prev && allRequiredDone) {
      respond(counterRef.current, 'pop')
      setAnnouncement(
        doneCount === totalCount
          ? `All ${totalCount} ${totalCount === 1 ? 'step' : 'steps'} complete`
          : 'All required steps complete'
      )
    } else if (prev && !allRequiredDone) {
      setAnnouncement('')
    }
  }, [allRequiredDone, doneCount, totalCount])

  function handleToggle(item: ChecklistItem, next: boolean) {
    if (item.disabled) return
    if (next) {
      if (!controlled) {
        respond(boxRefs.current.get(item.id), 'pop')
      } else {
        pendingPopRef.current = item.id
        window.clearTimeout(pendingTimerRef.current)
        pendingTimerRef.current = window.setTimeout(() => {
          pendingPopRef.current = null
        }, 0)
      }
    }
    if (!controlled) {
      setLocalDone((prev) => {
        const map = new Map(prev)
        map.set(item.id, next)
        return map
      })
    }
    onToggle?.(item.id, next)
  }

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const visibleItems = hideDone ? items.filter((item) => !isItemDone(item)) : items

  return (
    <section
      className="iris ir-checklist"
      data-plain={plain || undefined}
      data-animated={animated || undefined}
      data-complete={allRequiredDone || undefined}
      aria-labelledby={titleId}
    >
      <div className="ir-checklist-head">
        <div className="ir-checklist-top">
          <div className="ir-checklist-heading">
            <span id={titleId} className="ir-checklist-title ir-cut">
              {title}
            </span>
            {allRequiredDone && (
              <span
                className={animated ? 'ir-checklist-ready ir-change' : 'ir-checklist-ready'}
              >
                <CircleCheck size={12} aria-hidden="true" />
                <span>Ready</span>
              </span>
            )}
          </div>

          <div className="ir-checklist-meta">
            <span ref={counterRef} className="ir-value ir-checklist-counter">
              {doneCount} of {totalCount}
            </span>
            {showHideCompleted && totalCount > 0 && (
              <button
                type="button"
                {...pressFeedback}
                className="ir-action ir-checklist-filter"
                aria-pressed={hideDone}
                disabled={doneCount === 0 && !hideDone}
                onClick={() => setHideDone(!hideDone)}
              >
                <span>
                  {hideDone ? (
                    <Eye size={13} aria-hidden="true" />
                  ) : (
                    <EyeOff size={13} aria-hidden="true" />
                  )}
                  <span>{hideDone ? 'Show completed' : 'Hide completed'}</span>
                </span>
              </button>
            )}
          </div>
        </div>

        {description && <p className="ir-checklist-desc">{description}</p>}

        <div
          className="ir-checklist-track"
          role="progressbar"
          aria-label={`${title} completion`}
          aria-valuemin={0}
          aria-valuemax={totalCount}
          aria-valuenow={doneCount}
          aria-valuetext={`${doneCount} of ${totalCount} completed`}
          style={{ '--ir-checklist-progress': progress } as CSSProperties}
        >
          <span className="ir-checklist-fill" aria-hidden="true" />
        </div>
      </div>

      {items.length === 0 ? (
        <div className="ir-checklist-empty">No steps to verify</div>
      ) : visibleItems.length === 0 ? (
        <div className="ir-checklist-empty">
          <span>All steps completed</span>
          <button
            type="button"
            {...pressFeedback}
            className="ir-checklist-show-all"
            onClick={() => setHideDone(false)}
          >
            <span className="ir-contact">Show completed</span>
          </button>
        </div>
      ) : (
        <ul className="ir-checklist-list">
          {visibleItems.map((item) => {
            const done = isItemDone(item)
            const hasDetail = Boolean(item.description)
            const open = hasDetail && expanded.has(item.id)
            const checkId = `${baseId}-item-${item.id}`
            const detailId = `${baseId}-detail-${item.id}`

            return (
              <li
                key={item.id}
                className="ir-checklist-item"
                data-done={done || undefined}
                data-disabled={item.disabled || undefined}
                data-expanded={open || undefined}
              >
                <div className="ir-checklist-row">
                  <label
                    htmlFor={checkId}
                    {...pressFeedback}
                    className="ir-choice ir-checklist-label"
                    data-disabled={item.disabled || undefined}
                  >
                    <CheckboxBase.Root
                      ref={(node) => {
                        if (node) boxRefs.current.set(item.id, node)
                        else boxRefs.current.delete(item.id)
                      }}
                      id={checkId}
                      checked={done}
                      disabled={item.disabled}
                      aria-describedby={open && hasDetail ? detailId : undefined}
                      className="ir-checklist-box"
                      onCheckedChange={(checked) => handleToggle(item, checked === true)}
                    >
                      <CheckboxBase.Indicator forceMount>
                        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
                          <path
                            pathLength="1"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3 8 6.5 11.5 13 4.75"
                          />
                        </svg>
                      </CheckboxBase.Indicator>
                    </CheckboxBase.Root>
                    <span className="ir-checklist-text">
                      <span className="ir-checklist-name">{item.label}</span>
                      {item.optional && (
                        <span className="ir-checklist-optional">Optional</span>
                      )}
                    </span>
                  </label>

                  {(item.action || hasDetail) && (
                    <div className="ir-checklist-trail">
                      {item.action && (
                        <button
                          type="button"
                          {...pressFeedback}
                          className="ir-checklist-action"
                          disabled={item.disabled || item.action.disabled}
                          onClick={item.action.onClick}
                        >
                          <span className="ir-contact">{item.action.label}</span>
                        </button>
                      )}
                      {hasDetail && (
                        <button
                          type="button"
                          {...pressFeedback}
                          className="ir-action ir-checklist-expand"
                          aria-expanded={open}
                          aria-controls={detailId}
                          aria-label={`${open ? 'Hide' : 'Show'} details for ${item.label}`}
                          onClick={() => toggleExpand(item.id)}
                        >
                          <span>
                            <ChevronRight size={14} aria-hidden="true" />
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {hasDetail && (
                  <div
                    id={detailId}
                    className="ir-checklist-detail-wrap"
                    data-open={open || undefined}
                    hidden={!open}
                  >
                    <p className="ir-checklist-detail">{item.description}</p>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
    </section>
  )
}
