import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import * as Radio from 'radix-ui/radio-group'
import Check from 'lucide-react/icons/check'
import { pressFeedback } from './press'
import { useChoice } from './choice'
import { respond } from './respond'
import type { ValueProps } from './shared'

export interface ChoiceCardOption {
  value: string
  label: string
  description?: string
  icon?: ReactNode
  detail?: ReactNode
  disabled?: boolean
}

export interface ChoiceCardsProps extends ValueProps<string> {
  label: string
  options: readonly ChoiceCardOption[]
  columns?: 1 | 2
  name?: string
  disabled?: boolean
}

function moveCard(event: KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const group = event.currentTarget
  const enabled = Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]:enabled'))
  const index = enabled.findIndex((item) => item === event.target)
  if (index < 0) return
  event.preventDefault()
  event.stopPropagation()
  const rtl = group.matches(':dir(rtl)')
  const forward = event.key === 'ArrowDown' || (event.key === 'ArrowRight' && !rtl) || (event.key === 'ArrowLeft' && rtl)
  const next =
    event.key === 'Home'
      ? enabled[0]
      : event.key === 'End'
        ? enabled.at(-1)!
        : enabled[(index + (forward ? 1 : -1) + enabled.length) % enabled.length]
  flushSync(() => {
    next.focus()
    if (next.getAttribute('aria-checked') !== 'true') next.click()
  })
}

export function ChoiceCards({
  label,
  options,
  columns = 1,
  name,
  disabled,
  ...props
}: ChoiceCardsProps) {
  const id = useId()
  const { current, change } = useChoice(options, props.value, props.defaultValue, props.onValueChange)
  const cols = columns === 2 ? 2 : 1

  const cardRefs = useRef(new Map<string, HTMLButtonElement>())
  const checkRefs = useRef(new Map<string, HTMLSpanElement>())
  const pendingRef = useRef<string | null>(null)
  const pendingTimerRef = useRef(0)

  function answerChoice(chosen: string) {
    respond(cardRefs.current.get(chosen), 'glow')
    respond(checkRefs.current.get(chosen), 'pop')
  }

  useEffect(() => {
    if (props.value === undefined) return
    if (pendingRef.current !== null && pendingRef.current === current) {
      pendingRef.current = null
      window.clearTimeout(pendingTimerRef.current)
      answerChoice(current)
    }
  }, [current])

  useEffect(() => () => window.clearTimeout(pendingTimerRef.current), [])

  return (
    <Radio.Root
      className="iris ir-choice-cards"
      aria-label={label}
      name={name}
      disabled={disabled}
      value={current ?? ''}
      onKeyDownCapture={moveCard}
      onValueChange={(next) => {
        change(next)
        if (props.value === undefined) {
          answerChoice(next)
        } else {
          pendingRef.current = next
          window.clearTimeout(pendingTimerRef.current)
          pendingTimerRef.current = window.setTimeout(() => {
            pendingRef.current = null
          }, 0)
        }
      }}
    >
      <div className="ir-choice-cards-grid" data-columns={cols}>
        {options.map((option, index) => {
          const titleId = `${id}-t-${index}`
          const descId = option.description ? `${id}-d-${index}` : undefined
          const hasDetail =
            option.detail !== undefined &&
            option.detail !== null &&
            option.detail !== false &&
            option.detail !== ''
          const detailId = hasDetail ? `${id}-m-${index}` : undefined
          const describedBy = [descId, detailId].filter(Boolean).join(' ') || undefined

          return (
            <Radio.Item
              {...pressFeedback}
              ref={(node) => {
                if (node) cardRefs.current.set(option.value, node)
                else cardRefs.current.delete(option.value)
              }}
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className="ir-choice-cards-item"
              aria-labelledby={titleId}
              aria-describedby={describedBy}
            >
              <span className="ir-choice-cards-body">
                {option.icon && (
                  <span className="ir-choice-cards-icon" aria-hidden>
                    {option.icon}
                  </span>
                )}
                <span className="ir-choice-cards-copy">
                  <span className="ir-choice-cards-head">
                    <span id={titleId} className="ir-choice-cards-title">
                      {option.label}
                    </span>
                    {detailId && (
                      <span id={detailId} className="ir-choice-cards-detail">
                        {option.detail}
                      </span>
                    )}
                  </span>
                  {descId && (
                    <span id={descId} className="ir-choice-cards-desc">
                      {option.description}
                    </span>
                  )}
                </span>
                <span
                  ref={(node) => {
                    if (node) checkRefs.current.set(option.value, node)
                    else checkRefs.current.delete(option.value)
                  }}
                  className="ir-choice-cards-check"
                  aria-hidden
                >
                  <Check size={12} strokeWidth={2.4} />
                </span>
              </span>
            </Radio.Item>
          )
        })}
      </div>
    </Radio.Root>
  )
}
