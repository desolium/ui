import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import * as CheckboxBase from 'radix-ui/checkbox'
import ChevronRight from 'lucide-react/icons/chevron-right'
import CircleCheck from 'lucide-react/icons/circle-check'
import Eye from 'lucide-react/icons/eye'
import EyeOff from 'lucide-react/icons/eye-off'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { useValue } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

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

type FocusIntent =
  | { kind: 'item'; id: string; index: number; wasPointer: boolean }
  | { kind: 'action'; id: string; index: number; wasPointer: boolean }
  | { kind: 'show-all'; wasPointer: boolean }

interface ChecklistRowProps {
  id: string
  index: number
  label: string
  description?: string
  done: boolean
  optional?: boolean
  disabled?: boolean
  actionLabel?: string
  actionDisabled?: boolean
  actionOnClick?: () => void
  open: boolean
  animateDetail: boolean
  checkId: string
  detailId: string
  registerBox: (id: string, node: HTMLButtonElement | null) => void
  onToggleItem: (id: string, index: number, disabled: boolean | undefined, next: boolean) => void
  onToggleExpand: (id: string) => void
  onActionActivate: (
    id: string,
    index: number,
    btn: HTMLButtonElement | null,
    handler: () => void
  ) => void
}

const ChecklistRow = memo(function ChecklistRow({
  id,
  index,
  label,
  description,
  done,
  optional,
  disabled,
  actionLabel,
  actionDisabled,
  actionOnClick,
  open,
  animateDetail,
  checkId,
  detailId,
  registerBox,
  onToggleItem,
  onToggleExpand,
  onActionActivate,
}: ChecklistRowProps) {
  const hasDetail = Boolean(description)
  const hasAction = Boolean(actionLabel && actionOnClick)
  const actionRef = useRef<HTMLButtonElement>(null)

  const boxRefCallback = useCallback(
    (node: HTMLButtonElement | null) => registerBox(id, node),
    [id, registerBox]
  )

  return (
    <li
      className="ir-checklist-item"
      data-done={done || undefined}
      data-disabled={disabled || undefined}
      data-expanded={open || undefined}
    >
      <div className="ir-checklist-row">
        <label
          htmlFor={checkId}
          {...pressFeedback}
          className="ir-choice ir-checklist-label"
          data-disabled={disabled || undefined}
        >
          <CheckboxBase.Root
            ref={boxRefCallback}
            id={checkId}
            checked={done}
            disabled={disabled}
            aria-describedby={open && hasDetail ? detailId : undefined}
            className="ir-checklist-box"
            onCheckedChange={(checked) => onToggleItem(id, index, disabled, checked === true)}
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
            <span className="ir-checklist-name">{label}</span>
            {optional && <span className="ir-checklist-optional">Optional</span>}
          </span>
        </label>

        {(hasAction || hasDetail) && (
          <div className="ir-checklist-trail">
            {hasAction && (
              <button
                ref={actionRef}
                type="button"
                {...pressFeedback}
                className="ir-checklist-action"
                disabled={disabled || actionDisabled}
                onClick={() => onActionActivate(id, index, actionRef.current, actionOnClick!)}
              >
                <span className="ir-contact">{actionLabel}</span>
              </button>
            )}
            {hasDetail && (
              <button
                type="button"
                {...pressFeedback}
                className="ir-action ir-checklist-expand"
                aria-expanded={open}
                aria-controls={detailId}
                aria-label={`${open ? 'Hide' : 'Show'} details for ${label}`}
                onClick={() => onToggleExpand(id)}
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
          data-changed={animateDetail || undefined}
          hidden={!open}
        >
          <p className="ir-checklist-detail">{description}</p>
        </div>
      )}
    </li>
  )
})

function focusTarget(target: HTMLElement | null | undefined, wasPointer: boolean) {
  if (!target || !target.isConnected) return
  if (wasPointer) fromPointer(target)
  target.focus({ preventScroll: true })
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
  const [detailState, setDetailState] = useState<{
    expanded: ReadonlySet<string>
    animated: ReadonlySet<string>
  }>(() => ({
    expanded: new Set(defaultExpanded ?? []),
    animated: new Set(),
  }))
  const [hideDone, setHideDone] = useValue(
    {
      value: hideCompleted,
      defaultValue: defaultHideCompleted,
      onValueChange: onHideCompletedChange,
    },
    false
  )
  const [announcement, setAnnouncement] = useState('')

  const rootRef = useRef<HTMLElement>(null)
  const counterRef = useRef<HTMLSpanElement>(null)
  const filterBtnRef = useRef<HTMLButtonElement>(null)
  const showAllBtnRef = useRef<HTMLButtonElement>(null)
  const boxRefs = useRef(new Map<string, HTMLButtonElement>())
  const pendingPopRef = useRef<string | null>(null)
  const pendingTimerRef = useRef(0)
  const focusIntentRef = useRef<FocusIntent | null>(null)

  const controlledRef = useRef(controlled)
  controlledRef.current = controlled
  const onToggleRef = useRef(onToggle)
  onToggleRef.current = onToggle
  const hideDoneRef = useRef(hideDone)
  hideDoneRef.current = hideDone

  useEffect(() => () => window.clearTimeout(pendingTimerRef.current), [])

  const derived = useMemo(() => {
    const totalCount = items.length
    let doneCount = 0
    let requiredCount = 0
    let requiredDone = 0
    const doneById = new Map<string, boolean>()
    const visibleItems: ChecklistItem[] = []

    for (const item of items) {
      const done = controlled
        ? Boolean(item.done)
        : (localDone.get(item.id) ?? Boolean(item.done))
      doneById.set(item.id, done)
      if (done) doneCount++
      if (!item.optional) {
        requiredCount++
        if (done) requiredDone++
      }
      if (!hideDone || !done) {
        visibleItems.push(item)
      }
    }

    const allRequiredDone =
      totalCount > 0 && (requiredCount > 0 ? requiredDone === requiredCount : doneCount === totalCount)
    const progress = totalCount > 0 ? doneCount / totalCount : 0

    return { totalCount, doneCount, allRequiredDone, progress, doneById, visibleItems }
  }, [items, controlled, localDone, hideDone])

  const { totalCount, doneCount, allRequiredDone, progress, doneById, visibleItems } = derived

  const [readyState, setReadyState] = useState({ ready: allRequiredDone, changes: 0 })
  if (readyState.ready !== allRequiredDone) {
    setReadyState({ ready: allRequiredDone, changes: readyState.changes + 1 })
  }

  // Pop the check mark synchronously before paint when a controlled toggle commits to done=true.
  useBeforePaint(() => {
    if (!controlled || !pendingPopRef.current) return
    const targetId = pendingPopRef.current
    if (doneById.get(targetId)) {
      pendingPopRef.current = null
      window.clearTimeout(pendingTimerRef.current)
      respond(boxRefs.current.get(targetId), 'pop')
    }
  }, [controlled, doneById])

  // Restore focus cleanly when hiding completed rows, clearing the empty state, or removing an inline action.
  useBeforePaint(() => {
    const intent = focusIntentRef.current
    if (!intent) return
    focusIntentRef.current = null
    const doc = rootRef.current?.ownerDocument
    if (doc && doc.activeElement !== doc.body) return

    if (intent.kind === 'show-all') {
      const firstBox = visibleItems[0] ? boxRefs.current.get(visibleItems[0].id) : undefined
      focusTarget(filterBtnRef.current ?? firstBox, intent.wasPointer)
      return
    }

    if (intent.kind === 'action') {
      const sameItemBox = boxRefs.current.get(intent.id)
      if (sameItemBox) {
        focusTarget(sameItemBox, intent.wasPointer)
        return
      }
    }

    if (visibleItems.length > 0) {
      const nextItem = visibleItems[Math.min(intent.index, visibleItems.length - 1)]
      focusTarget(boxRefs.current.get(nextItem.id), intent.wasPointer)
    } else {
      focusTarget(showAllBtnRef.current ?? filterBtnRef.current, intent.wasPointer)
    }
  }, [visibleItems, hideDone, items])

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

  const registerBox = useCallback((id: string, node: HTMLButtonElement | null) => {
    if (node) boxRefs.current.set(id, node)
    else boxRefs.current.delete(id)
  }, [])

  const handleToggleItem = useCallback(
    (id: string, index: number, disabled: boolean | undefined, next: boolean) => {
      if (disabled) return
      const box = boxRefs.current.get(id)
      const labelEl = box?.closest('label')
      const doc = box?.ownerDocument
      if (next && hideDoneRef.current && box && doc?.activeElement === box) {
        const wasPointer = Boolean(
          box.hasAttribute('data-ir-pointer') || labelEl?.hasAttribute('data-ir-pointer')
        )
        focusIntentRef.current = { kind: 'item', id, index, wasPointer }
      }

      if (next) {
        if (!controlledRef.current) {
          respond(box, 'pop')
        } else {
          pendingPopRef.current = id
          window.clearTimeout(pendingTimerRef.current)
          pendingTimerRef.current = window.setTimeout(() => {
            pendingPopRef.current = null
          }, 150)
        }
      }
      if (!controlledRef.current) {
        setLocalDone((prev) => {
          const map = new Map(prev)
          map.set(id, next)
          return map
        })
      }
      onToggleRef.current?.(id, next)
    },
    []
  )

  const handleActionActivate = useCallback(
    (id: string, index: number, btn: HTMLButtonElement | null, handler: () => void) => {
      const doc = btn?.ownerDocument
      if (btn && doc?.activeElement === btn) {
        focusIntentRef.current = {
          kind: 'action',
          id,
          index,
          wasPointer: btn.hasAttribute('data-ir-pointer'),
        }
      }
      handler()
    },
    []
  )

  const toggleExpand = useCallback((id: string) => {
    setDetailState((prev) => {
      const expanded = new Set(prev.expanded)
      if (expanded.has(id)) {
        expanded.delete(id)
        return { expanded, animated: prev.animated }
      }
      expanded.add(id)
      const animated = prev.animated.has(id) ? prev.animated : new Set(prev.animated).add(id)
      return { expanded, animated }
    })
  }, [])

  function handleShowAll() {
    const btn = showAllBtnRef.current
    const doc = btn?.ownerDocument
    if (btn && doc?.activeElement === btn) {
      focusIntentRef.current = {
        kind: 'show-all',
        wasPointer: btn.hasAttribute('data-ir-pointer'),
      }
    }
    setHideDone(false)
  }

  return (
    <section
      ref={rootRef}
      className="iris ir-checklist"
      data-plain={plain || undefined}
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
                key={readyState.changes}
                className="ir-checklist-ready"
                data-changed={readyState.changes > 0 || undefined}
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
                ref={filterBtnRef}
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
            ref={showAllBtnRef}
            type="button"
            {...pressFeedback}
            className="ir-checklist-show-all"
            onClick={handleShowAll}
          >
            <span className="ir-contact">Show completed</span>
          </button>
        </div>
      ) : (
        <ul className="ir-checklist-list">
          {visibleItems.map((item, index) => {
            const done = doneById.get(item.id) ?? false
            const hasDetail = Boolean(item.description)
            const open = hasDetail && detailState.expanded.has(item.id)
            const safeKey = encodeURIComponent(item.id)

            return (
              <ChecklistRow
                key={item.id}
                id={item.id}
                index={index}
                label={item.label}
                description={item.description}
                done={done}
                optional={item.optional}
                disabled={item.disabled}
                actionLabel={item.action?.label}
                actionDisabled={item.action?.disabled}
                actionOnClick={item.action?.onClick}
                open={open}
                animateDetail={open && detailState.animated.has(item.id)}
                checkId={`${baseId}-item-${safeKey}`}
                detailId={`${baseId}-detail-${safeKey}`}
                registerBox={registerBox}
                onToggleItem={handleToggleItem}
                onToggleExpand={toggleExpand}
                onActionActivate={handleActionActivate}
              />
            )
          })}
        </ul>
      )}

      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </section>
  )
}
