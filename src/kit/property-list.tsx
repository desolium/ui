import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import * as M from 'radix-ui/dropdown-menu'
import Check from 'lucide-react/icons/check'
import ChevronDown from 'lucide-react/icons/chevron-down'
import Copy from 'lucide-react/icons/copy'
import { pressFeedback } from './press'
import type { Tone } from './shared'

export interface PropertyOption {
  value: string
  label: string
  icon?: ReactNode
  tone?: Tone
}

export interface PropertyItem {
  id: string
  label: string
  icon?: ReactNode
  value?: ReactNode
  tone?: Tone
  options?: readonly PropertyOption[]
  selected?: string
  onSelect?: (value: string) => void
  copy?: string
  href?: string
}

export interface PropertyListProps {
  label: string
  items: readonly PropertyItem[]
  columns?: 1 | 2
  labelWidth?: number | string
  /** Drop the frame and background, for content that already sits on a panel. */
  plain?: boolean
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

function formatWidth(width: number | string) {
  return typeof width === 'number' ? `${Math.max(0, width)}px` : width
}

const PropertyOptionMenu = memo(function PropertyOptionMenu({
  options,
  current,
  withLead,
  onChoose,
}: {
  options: readonly PropertyOption[]
  current: string | undefined
  withLead: boolean
  onChoose: (next: string) => void
}) {
  return (
    <M.RadioGroup value={current ?? ''} onValueChange={onChoose}>
      {options.map((option) => (
        <M.RadioItem
          key={option.value}
          value={option.value}
          textValue={option.label}
          className="ir-option ir-property-list-option"
          {...pressFeedback}
        >
          {withLead && (
            <span
              className={option.tone ? 'ir-option-icon ir-tone' : 'ir-option-icon'}
              data-tone={option.tone}
              aria-hidden="true"
            >
              {option.icon ?? (option.tone ? <span className="ir-property-list-dot" /> : null)}
            </span>
          )}
          <span className="ir-option-name">{option.label}</span>
          <M.ItemIndicator className="ir-property-list-check">
            <Check size={15} aria-hidden="true" />
          </M.ItemIndicator>
        </M.RadioItem>
      ))}
    </M.RadioGroup>
  )
})

function PropertyOptionControl({
  item,
  labelId,
}: {
  item: PropertyItem
  labelId: string
}) {
  const valueId = useId()
  const options = item.options ?? []
  const [local, setLocal] = useState<string | undefined>(undefined)
  const current = item.selected !== undefined ? item.selected : local
  const { optionMap, withLead } = useMemo(() => {
    const map = new Map<string, PropertyOption>()
    let hasLead = false
    for (const option of options) {
      map.set(option.value, option)
      if (option.icon || option.tone) hasLead = true
    }
    return { optionMap: map, withLead: hasLead }
  }, [options])
  const active = current !== undefined ? optionMap.get(current) : undefined

  const [change, setChange] = useState({ count: 0, prev: current })
  if (change.prev !== current) {
    setChange({ count: change.count + 1, prev: current })
  }
  const changeCount = change.count

  function choose(next: string) {
    if (item.selected === undefined) setLocal(next)
    item.onSelect?.(next)
  }

  const hasCustomValue = item.value !== undefined
  const isEmpty = !hasCustomValue && !active

  return (
    <M.Root modal={false}>
      <M.Trigger asChild>
        <button
          type="button"
          {...pressFeedback}
          className="ir-property-list-trigger"
          aria-labelledby={`${labelId} ${valueId}`}
        >
          <span className="ir-property-list-trigger-body">
            <span
              id={valueId}
              key={changeCount}
              className={changeCount > 0 ? 'ir-property-list-val ir-change' : 'ir-property-list-val'}
              data-empty={isEmpty || undefined}
            >
              {hasCustomValue ? (
                item.value
              ) : active ? (
                <>
                  {active.icon ? (
                    <span
                      className={
                        active.tone ? 'ir-property-list-val-icon ir-tone' : 'ir-property-list-val-icon'
                      }
                      data-tone={active.tone}
                      aria-hidden="true"
                    >
                      {active.icon}
                    </span>
                  ) : active.tone ? (
                    <span
                      className="ir-property-list-tone-dot ir-tone"
                      data-tone={active.tone}
                      aria-hidden="true"
                    >
                      <span className="ir-property-list-dot" />
                    </span>
                  ) : null}
                  <span className="ir-property-list-val-text">{active.label}</span>
                </>
              ) : (
                'Select…'
              )}
            </span>
          </span>
          <ChevronDown size={13} className="ir-property-list-chevron" aria-hidden="true" />
        </button>
      </M.Trigger>
      <M.Portal>
        <M.Content
          {...directInput}
          className="iris ir-float ir-dropdown ir-property-list-menu"
          aria-label={item.label}
          aria-labelledby={undefined}
          align="start"
          sideOffset={6}
          collisionPadding={16}
          onCloseAutoFocus={preserveNewFocus}
        >
          <PropertyOptionMenu
            options={options}
            current={current}
            withLead={withLead}
            onChoose={choose}
          />
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}

function PropertyCopyAction({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false)
  const sequence = useRef(0)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    setCopied(false)
    return () => {
      sequence.current++
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current)
        timerRef.current = undefined
      }
    }
  }, [text])

  async function copy() {
    if (!text) return
    const seq = ++sequence.current
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      try {
        const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        ok = document.execCommand('copy')
        area.remove()
        prevFocus?.focus({ preventScroll: true })
      } catch {
        ok = false
      }
    }
    if (seq !== sequence.current || !ok) return
    setCopied(true)
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = undefined
      setCopied(false)
    }, 2000)
  }

  return (
    <span className="ir-property-list-copy-wrap">
      <span className="ir-property-list-copied" role="status">
        {copied && <span className="ir-change">Copied</span>}
      </span>
      <button
        type="button"
        {...pressFeedback}
        className="ir-property-list-copy"
        aria-label={`Copy ${label}`}
        data-copied={copied || undefined}
        onClick={copy}
      >
        <span className="ir-contact">
          {copied ? (
            <Check size={14} className="ir-change" aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
        </span>
      </button>
    </span>
  )
}

function PropertyRow({ item }: { item: PropertyItem }) {
  const labelId = useId()
  const hasOptions = Boolean(item.options && item.options.length > 0)
  const hasCopy = typeof item.copy === 'string' && item.copy.length > 0
  const toneMark =
    !hasOptions && item.tone ? (
      <span className="ir-property-list-tone-dot ir-tone" data-tone={item.tone} aria-hidden="true">
        <span className="ir-property-list-dot" />
      </span>
    ) : null

  return (
    <div className="ir-property-list-row">
      <dt id={labelId} className="ir-property-list-label">
        {item.icon && (
          <span className="ir-property-list-icon" aria-hidden="true">
            {item.icon}
          </span>
        )}
        <span className="ir-property-list-name">{item.label}</span>
      </dt>
      <dd className="ir-property-list-value">
        {hasOptions ? (
          <PropertyOptionControl item={item} labelId={labelId} />
        ) : item.href ? (
          <a className="ir-property-list-link" href={item.href} {...pressFeedback}>
            <span className="ir-contact">
              {toneMark}
              <span className="ir-property-list-text-body">{item.value ?? item.href}</span>
            </span>
          </a>
        ) : (
          <span className="ir-property-list-text">
            {toneMark}
            <span className="ir-property-list-text-body">{item.value ?? item.copy ?? '—'}</span>
          </span>
        )}
        {hasCopy && <PropertyCopyAction label={item.label} text={item.copy!} />}
      </dd>
    </div>
  )
}

export function PropertyList({ label, items = [], columns = 1, labelWidth, plain }: PropertyListProps) {
  const cols = columns === 2 ? 2 : 1
  const style =
    labelWidth !== undefined
      ? ({ '--ir-property-label': formatWidth(labelWidth) } as CSSProperties)
      : undefined

  return (
    <div className="iris ir-property-list" data-columns={cols} data-plain={plain || undefined} style={style}>
      <dl className="ir-property-list-list" aria-label={label}>
        {items.map((item) => (
          <PropertyRow key={item.id} item={item} />
        ))}
      </dl>
    </div>
  )
}
