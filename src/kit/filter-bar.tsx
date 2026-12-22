import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import * as P from 'radix-ui/popover'
import ArrowLeft from 'lucide-react/icons/arrow-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Plus from 'lucide-react/icons/plus'
import X from 'lucide-react/icons/x'
import { fromPointer, pressFeedback } from './press'
import { ActionKey, clamp, useValue, type ValueProps } from './shared'

export type FilterOperator = 'is' | 'is not'

export interface FilterOption {
  value: string
  label: string
}

export interface FilterField {
  value: string
  label: string
  icon?: ReactNode
  options: readonly FilterOption[]
}

export interface FilterRule {
  field: string
  operator: FilterOperator
  values: string[]
}

export interface FilterBarProps extends ValueProps<FilterRule[]> {
  label: string
  fields: readonly FilterField[]
  results?: number
  disabled?: boolean
}

type AddStep = { kind: 'fields' } | { kind: 'options'; field: string }

interface ChipPopoverState {
  ruleIndex: number
  field: string
  operator: FilterOperator
  detached: boolean
}

type PendingFocus =
  | { target: 'chip'; index: number; fromMouse?: boolean; onlyIfLost?: boolean }
  | { target: 'add'; fromMouse?: boolean }

function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}

function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) event.preventDefault()
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

function summarizeValues(optionLabels: ReadonlyMap<string, string>, values: readonly string[]) {
  if (values.length === 0) return { text: 'Any', full: '', collapsed: false }
  const labels = values.map((entry) => optionLabels.get(entry) ?? entry)
  const full = labels.join(', ')
  if (labels.length >= 3 || (labels.length > 1 && full.length > 24)) {
    return { text: `${labels.length} selected`, full, collapsed: true }
  }
  return { text: full, full, collapsed: false }
}

function moveListFocus(
  event: KeyboardEvent<HTMLElement>,
  container: HTMLElement | null,
  selector: string
) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return false
  const items = container ? Array.from(container.querySelectorAll<HTMLButtonElement>(selector)) : []
  if (items.length === 0) return false
  const index = items.findIndex((item) => item === event.target)
  event.preventDefault()
  const next =
    event.key === 'Home'
      ? items[0]
      : event.key === 'End'
        ? items[items.length - 1]
        : index < 0
          ? items[0]
          : items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
  next.focus()
  return true
}

function OptionList({
  field,
  values,
  onToggle,
  onBack,
}: {
  field: FilterField
  values: readonly string[]
  onToggle: (optionValue: string) => void
  onBack?: () => void
}) {
  const listRef = useRef<HTMLDivElement>(null)

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (moveListFocus(event, listRef.current, 'button[role="checkbox"]:enabled')) return
    if (!onBack || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const backKey = event.currentTarget.matches(':dir(rtl)') ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === backKey) {
      event.preventDefault()
      onBack()
    }
  }

  return (
    <div
      ref={listRef}
      className="ir-filter-bar-list"
      role="group"
      aria-label={field.label + ' options'}
      onKeyDown={handleKeyDown}
    >
      {field.options.length === 0 ? (
        <div className="ir-filter-bar-empty">No options</div>
      ) : (
        field.options.map((option) => {
          const checked = values.includes(option.value)
          return (
            <button
              key={option.value}
              type="button"
              role="checkbox"
              aria-checked={checked}
              {...pressFeedback}
              className="ir-option ir-filter-bar-option"
              data-option={option.value}
              onClick={() => onToggle(option.value)}
            >
              <span
                className="ir-filter-bar-check"
                data-checked={checked ? 'true' : undefined}
                aria-hidden="true"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    pathLength="1"
                    d="M2.25 6.25 4.75 8.75 9.75 3.5"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="ir-label">
                <span className="ir-cut">{option.label}</span>
              </span>
            </button>
          )
        })
      )}
    </div>
  )
}

function ChipFilterPanel({
  field,
  values,
  onToggle,
}: {
  field: FilterField
  values: readonly string[]
  onToggle: (optionValue: string) => void
}) {
  return (
    <>
      <div className="ir-filter-bar-panel-head">
        <span className="ir-filter-bar-panel-heading">
          {field.icon && (
            <span className="ir-filter-bar-icon" aria-hidden="true">
              {field.icon}
            </span>
          )}
          <span className="ir-cut">{field.label}</span>
        </span>
        <span className="ir-value">{values.length} selected</span>
      </div>
      <OptionList field={field} values={values} onToggle={onToggle} />
    </>
  )
}

function AddFilterPanel({
  addStep,
  addNavigated,
  fields,
  rules,
  activeAddField,
  activeAddValues,
  withFieldIcon,
  onOpenField,
  onBack,
  onToggle,
}: {
  addStep: AddStep
  addNavigated: boolean
  fields: readonly FilterField[]
  rules: readonly FilterRule[]
  activeAddField?: FilterField
  activeAddValues: readonly string[]
  withFieldIcon: boolean
  onOpenField: (fieldValue: string) => void
  onBack: () => void
  onToggle: (fieldValue: string, optionValue: string) => void
}) {
  if (addStep.kind === 'fields' || !activeAddField) {
    return (
      <div key="fields" className="ir-filter-bar-step" data-animate={addNavigated || undefined}>
        <div className="ir-filter-bar-panel-head">
          <span className="ir-filter-bar-panel-heading">Filter by</span>
        </div>
        <div
          className="ir-filter-bar-list"
          role="group"
          aria-label="Filter fields"
          onKeyDown={(event) => {
            if (moveListFocus(event, event.currentTarget, '.ir-filter-bar-field-option:enabled')) {
              return
            }
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
            const forwardKey = event.currentTarget.matches(':dir(rtl)') ? 'ArrowLeft' : 'ArrowRight'
            if (event.key === forwardKey && event.target instanceof HTMLButtonElement) {
              const targetField = event.target.dataset.field
              if (targetField) {
                event.preventDefault()
                onOpenField(targetField)
              }
            }
          }}
        >
          {fields.map((field) => {
            const count = rules.find((rule) => rule.field === field.value)?.values.length ?? 0
            return (
              <button
                key={field.value}
                type="button"
                {...pressFeedback}
                className="ir-option ir-filter-bar-option ir-filter-bar-field-option"
                data-field={field.value}
                onClick={() => onOpenField(field.value)}
              >
                <span className="ir-label">
                  {(field.icon || withFieldIcon) && (
                    <span className="ir-option-icon" aria-hidden="true">
                      {field.icon}
                    </span>
                  )}
                  <span className="ir-cut">{field.label}</span>
                </span>
                <span className="ir-filter-bar-option-meta" aria-hidden="true">
                  {count > 0 && <span className="ir-value">{count}</span>}
                  <ChevronRight size={14} className="ir-filter-bar-chevron" />
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div
      key={'options-' + activeAddField.value}
      className="ir-filter-bar-step"
      data-animate={addNavigated || undefined}
    >
      <div className="ir-filter-bar-panel-head" data-back="">
        <ActionKey className="ir-filter-bar-back" aria-label="Back to fields" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back
        </ActionKey>
        <span className="ir-cut ir-filter-bar-panel-title">{activeAddField.label}</span>
      </div>
      <OptionList
        field={activeAddField}
        values={activeAddValues}
        onToggle={(optionValue) => onToggle(activeAddField.value, optionValue)}
        onBack={onBack}
      />
    </div>
  )
}

export function FilterBar({ label, fields = [], results, disabled, ...props }: FilterBarProps) {
  const [raw, setRules] = useValue<FilterRule[]>(props, [])
  const [addOpen, setAddOpen] = useState(false)
  const [addStep, setAddStep] = useState<AddStep>({ kind: 'fields' })
  const [addNavigated, setAddNavigated] = useState(false)
  const [chipPopover, setChipPopover] = useState<ChipPopoverState | null>(null)
  const [animated, setAnimated] = useState(false)
  const [flippedChip, setFlippedChip] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const containerRef = useRef<HTMLDivElement>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const addPanelRef = useRef<HTMLDivElement>(null)
  const chipPanelRef = useRef<HTMLDivElement>(null)
  const lastAddField = useRef<string | null>(null)
  const pendingFocus = useRef<PendingFocus | null>(null)
  const skipChipCloseFocus = useRef(false)
  const lastAnnouncementRef = useRef('')

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  useEffect(() => {
    if (disabled) {
      if (addOpen) setAddOpen(false)
      if (chipPopover) setChipPopover(null)
    }
  }, [disabled, addOpen, chipPopover])

  const { fieldIndex, withFieldIcon } = useMemo(() => {
    const index = new Map<string, { field: FilterField; optionLabels: Map<string, string> }>()
    let hasIcon = false
    for (const field of fields) {
      const optionLabels = new Map<string, string>()
      for (const option of field.options) optionLabels.set(option.value, option.label)
      index.set(field.value, { field, optionLabels })
      if (field.icon) hasIcon = true
    }
    return { fieldIndex: index, withFieldIcon: hasIcon }
  }, [fields])

  const rules = useMemo(() => {
    const out: FilterRule[] = []
    for (const rule of raw) {
      const entry = fieldIndex.get(rule.field)
      if (!entry) continue
      const seen = new Set<string>()
      const values: string[] = []
      for (const value of rule.values) {
        if (entry.optionLabels.has(value) && !seen.has(value)) {
          seen.add(value)
          values.push(value)
        }
      }
      if (values.length > 0) {
        out.push({
          field: rule.field,
          operator: rule.operator === 'is not' ? 'is not' : 'is',
          values,
        })
      }
    }
    return out
  }, [raw, fieldIndex])

  useBeforePaint(() => {
    const pending = pendingFocus.current
    if (!pending) return
    pendingFocus.current = null
    if (pending.target === 'add') {
      const target = addButtonRef.current
      if (target) {
        if (pending.fromMouse) fromPointer(target)
        target.focus()
      }
      return
    }
    if (pending.onlyIfLost) {
      const root = containerRef.current
      const doc = root?.ownerDocument
      const active = doc?.activeElement
      if (active && active !== doc?.body && root && !root.contains(active)) return
    }
    const chips = containerRef.current?.querySelectorAll<HTMLElement>('.ir-filter-bar-chip')
    const targetChip = chips?.[pending.index]
    const focusTarget =
      targetChip?.querySelector<HTMLButtonElement>('.ir-filter-bar-remove:enabled') ??
      targetChip?.querySelector<HTMLButtonElement>('button:enabled') ??
      addButtonRef.current
    if (focusTarget) {
      if (pending.fromMouse) fromPointer(focusTarget)
      focusTarget.focus()
    }
  }, [rules.length, chipPopover])

  // Move focus cleanly when switching between fields and options inside the Add filter popover.
  useBeforePaint(() => {
    if (!addOpen || !addNavigated) return
    const panel = addPanelRef.current
    if (!panel) return
    if (addStep.kind === 'options') {
      const target =
        panel.querySelector<HTMLButtonElement>('button[role="checkbox"][aria-checked="true"]:enabled') ??
        panel.querySelector<HTMLButtonElement>('button[role="checkbox"]:enabled') ??
        panel.querySelector<HTMLButtonElement>('.ir-filter-bar-back:enabled')
      target?.focus()
    } else {
      const previous = lastAddField.current
      const fieldButtons = Array.from(
        panel.querySelectorAll<HTMLButtonElement>('.ir-filter-bar-field-option:enabled')
      )
      const target = fieldButtons.find((btn) => btn.dataset.field === previous) ?? fieldButtons[0]
      target?.focus()
    }
  }, [addOpen, addStep, addNavigated])

  function onAddOpenChange(next: boolean) {
    if (disabled && next) return
    if (next) {
      setChipPopover(null)
      setAddStep({ kind: 'fields' })
      setAddNavigated(false)
    }
    setAddOpen(next)
  }

  function openAddField(fieldValue: string) {
    lastAddField.current = fieldValue
    setAddNavigated(true)
    setAddStep({ kind: 'options', field: fieldValue })
  }

  function backToFields() {
    setAddNavigated(true)
    setAddStep({ kind: 'fields' })
  }

  function toggleFromAdd(fieldValue: string, optionValue: string) {
    if (disabled) return
    const existingIndex = rules.findIndex((rule) => rule.field === fieldValue)
    if (existingIndex >= 0) {
      const existing = rules[existingIndex]
      const nextValues = existing.values.includes(optionValue)
        ? existing.values.filter((entry) => entry !== optionValue)
        : [...existing.values, optionValue]
      if (nextValues.length === 0) {
        setRules(rules.filter((_, index) => index !== existingIndex))
      } else {
        setRules(
          rules.map((rule, index) => (index === existingIndex ? { ...rule, values: nextValues } : rule))
        )
      }
    } else {
      setAnimated(true)
      setRules([...rules, { field: fieldValue, operator: 'is', values: [optionValue] }])
    }
  }

  function toggleFromChip(optionValue: string) {
    if (disabled || !chipPopover) return
    if (chipPopover.detached) {
      const insertAt = clamp(chipPopover.ruleIndex, 0, rules.length)
      const next = [...rules]
      next.splice(insertAt, 0, {
        field: chipPopover.field,
        operator: chipPopover.operator,
        values: [optionValue],
      })
      setChipPopover({ ...chipPopover, ruleIndex: insertAt, detached: false })
      setRules(next)
      return
    }
    const current = rules[chipPopover.ruleIndex]
    if (!current) return
    const nextValues = current.values.includes(optionValue)
      ? current.values.filter((entry) => entry !== optionValue)
      : [...current.values, optionValue]
    if (nextValues.length === 0) {
      setChipPopover({ ...chipPopover, detached: true })
      setRules(rules.filter((_, index) => index !== chipPopover.ruleIndex))
    } else {
      setRules(
        rules.map((rule, index) =>
          index === chipPopover.ruleIndex ? { ...rule, values: nextValues } : rule
        )
      )
    }
  }

  function flipOperator(ruleIndex: number, chipKey: string) {
    if (disabled) return
    const current = rules[ruleIndex]
    if (!current) return
    const nextOperator: FilterOperator = current.operator === 'is' ? 'is not' : 'is'
    setFlippedChip(chipKey)
    setRules(
      rules.map((rule, index) => (index === ruleIndex ? { ...rule, operator: nextOperator } : rule))
    )
  }

  function removeFilter(ruleIndex: number, fieldLabel: string, fromMouse = false) {
    if (disabled) return
    if (chipPopover && chipPopover.ruleIndex === ruleIndex) {
      skipChipCloseFocus.current = true
      setChipPopover(null)
    }
    pendingFocus.current = { target: 'chip', index: ruleIndex, fromMouse }
    setRules(rules.filter((_, index) => index !== ruleIndex))
    announce(`Removed ${fieldLabel} filter.`)
  }

  function clearAll(fromMouse = false) {
    if (disabled) return
    setAddOpen(false)
    setChipPopover(null)
    pendingFocus.current = { target: 'add', fromMouse }
    setRules([])
    announce('Cleared all filters.')
  }

  const seenFields = new Set<string>()
  const displayItems: { rule: FilterRule; ruleIndex: number; detached: boolean; key: string }[] = rules.map(
    (rule, index) => {
      const first = !seenFields.has(rule.field)
      seenFields.add(rule.field)
      return {
        rule,
        ruleIndex: index,
        detached: false,
        key: first ? rule.field : `${rule.field}-${index}`,
      }
    }
  )

  if (chipPopover?.detached && fieldIndex.has(chipPopover.field)) {
    const insertAt = clamp(chipPopover.ruleIndex, 0, displayItems.length)
    displayItems.splice(insertAt, 0, {
      rule: { field: chipPopover.field, operator: chipPopover.operator, values: [] },
      ruleIndex: insertAt,
      detached: true,
      key: `${chipPopover.field}-draft-${insertAt}`,
    })
  }

  const activeAddField = addStep.kind === 'options' ? fieldIndex.get(addStep.field)?.field : undefined
  const activeAddValues =
    activeAddField ? rules.find((rule) => rule.field === activeAddField.value)?.values ?? [] : []
  const hasResults = results !== undefined && Number.isFinite(results)
  const safeResults = hasResults ? Math.max(0, Math.round(results)) : 0

  return (
    <div
      ref={containerRef}
      className="iris ir-filter-bar"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>

      {displayItems.map((item) => {
        const entry = fieldIndex.get(item.rule.field)
        if (!entry) return null
        const { field, optionLabels } = entry
        const summary = summarizeValues(optionLabels, item.rule.values)
        const isEditing =
          chipPopover !== null &&
          chipPopover.detached === item.detached &&
          chipPopover.ruleIndex === item.ruleIndex
        const nextOperator: FilterOperator = item.rule.operator === 'is' ? 'is not' : 'is'

        return (
          <div
            key={item.key}
            className="ir-filter-bar-chip"
            role="group"
            aria-label={`${field.label} ${item.rule.operator} ${summary.full || 'none'}`}
            data-animate={animated || undefined}
          >
            <span className="ir-filter-bar-field">
              {field.icon && (
                <span className="ir-filter-bar-icon" aria-hidden="true">
                  {field.icon}
                </span>
              )}
              <span className="ir-cut">{field.label}</span>
            </span>

            <button
              type="button"
              {...pressFeedback}
              className="ir-filter-bar-op"
              disabled={disabled || item.detached}
              aria-label={`${field.label} operator ${item.rule.operator}, switch to ${nextOperator}`}
              onClick={() => flipOperator(item.ruleIndex, item.key)}
            >
              {/* The longer word holds the width, so the chip keeps its size. */}
              <span className="ir-filter-bar-op-size" aria-hidden>
                is not
              </span>
              <span
                key={item.rule.operator}
                className={flippedChip === item.key ? 'ir-change' : undefined}
              >
                {item.rule.operator}
              </span>
            </button>

            <P.Root
              open={isEditing}
              onOpenChange={(next) => {
                if (disabled && next) return
                if (next) {
                  setAddOpen(false)
                  skipChipCloseFocus.current = false
                  setChipPopover({
                    ruleIndex: item.ruleIndex,
                    field: item.rule.field,
                    operator: item.rule.operator,
                    detached: item.detached,
                  })
                } else {
                  if (item.detached) {
                    skipChipCloseFocus.current = true
                    pendingFocus.current = { target: 'chip', index: item.ruleIndex, onlyIfLost: true }
                  }
                  setChipPopover(null)
                }
              }}
            >
              <P.Trigger asChild>
                <button
                  type="button"
                  {...pressFeedback}
                  className="ir-filter-bar-values"
                  disabled={disabled}
                  data-empty={item.rule.values.length === 0 || undefined}
                  title={summary.collapsed ? summary.full : undefined}
                  aria-label={`${field.label} ${item.rule.operator} ${summary.full || 'none'}, edit values`}
                >
                  <span className="ir-contact">
                    <span className="ir-cut">{summary.text}</span>
                  </span>
                </button>
              </P.Trigger>
              <P.Portal>
                <P.Content
                  ref={chipPanelRef}
                  className="iris ir-float ir-filter-bar-panel"
                  aria-label={`${field.label} filter options`}
                  align="start"
                  sideOffset={8}
                  collisionPadding={16}
                  onPointerDownCapture={finishEntry}
                  onKeyDownCapture={finishEntry}
                  onInputCapture={finishEntry}
                  onOpenAutoFocus={(event) => {
                    event.preventDefault()
                    const target =
                      chipPanelRef.current?.querySelector<HTMLButtonElement>(
                        'button[role="checkbox"][aria-checked="true"]:enabled'
                      ) ??
                      chipPanelRef.current?.querySelector<HTMLButtonElement>(
                        'button[role="checkbox"]:enabled'
                      )
                    target?.focus()
                  }}
                  onCloseAutoFocus={(event) => {
                    if (skipChipCloseFocus.current) {
                      skipChipCloseFocus.current = false
                      event.preventDefault()
                      return
                    }
                    preserveNewFocus(event)
                  }}
                >
                  <ChipFilterPanel field={field} values={item.rule.values} onToggle={toggleFromChip} />
                </P.Content>
              </P.Portal>
            </P.Root>

            <button
              type="button"
              {...pressFeedback}
              className="ir-filter-bar-remove"
              disabled={disabled}
              aria-label={`Remove ${field.label} filter`}
              onClick={(event) => {
                const fromMouse = event.detail > 0
                if (item.detached) {
                  skipChipCloseFocus.current = true
                  pendingFocus.current = { target: 'chip', index: item.ruleIndex, fromMouse }
                  setChipPopover(null)
                } else {
                  removeFilter(item.ruleIndex, field.label, fromMouse)
                }
              }}
            >
              <span className="ir-contact">
                <X size={13} aria-hidden="true" />
              </span>
            </button>
          </div>
        )
      })}

      <P.Root open={addOpen} onOpenChange={onAddOpenChange}>
        <P.Trigger asChild>
          <button
            ref={addButtonRef}
            type="button"
            {...pressFeedback}
            className="ir-filter-bar-add"
            disabled={disabled || fields.length === 0}
          >
            <span className="ir-contact">
              <Plus size={14} aria-hidden="true" />
              <span>Add filter</span>
            </span>
          </button>
        </P.Trigger>
        <P.Portal>
          <P.Content
            ref={addPanelRef}
            className="iris ir-float ir-filter-bar-panel"
            aria-label={activeAddField ? `${activeAddField.label} filter options` : 'Filter fields'}
            align="start"
            sideOffset={8}
            collisionPadding={16}
            onPointerDownCapture={finishEntry}
            onKeyDownCapture={finishEntry}
            onInputCapture={finishEntry}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              addPanelRef.current
                ?.querySelector<HTMLButtonElement>('.ir-filter-bar-field-option:enabled')
                ?.focus()
            }}
            onCloseAutoFocus={preserveNewFocus}
          >
            <AddFilterPanel
              addStep={addStep}
              addNavigated={addNavigated}
              fields={fields}
              rules={rules}
              activeAddField={activeAddField}
              activeAddValues={activeAddValues}
              withFieldIcon={withFieldIcon}
              onOpenField={openAddField}
              onBack={backToFields}
              onToggle={toggleFromAdd}
            />
          </P.Content>
        </P.Portal>
      </P.Root>

      {rules.length >= 2 && (
        <button
          type="button"
          {...pressFeedback}
          className="ir-filter-bar-clear"
          disabled={disabled}
          onClick={(event) => clearAll(event.detail > 0)}
        >
          <span className="ir-contact">Clear</span>
        </button>
      )}

      {hasResults && (
        <span
          className="ir-value ir-filter-bar-results"
          role="status"
          aria-atomic="true"
        >
          {safeResults} {safeResults === 1 ? 'result' : 'results'}
        </span>
      )}
    </div>
  )
}
