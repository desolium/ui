import { useState, type KeyboardEvent, type TransitionEvent } from 'react'
import { flushSync } from 'react-dom'
import { pulse } from './press'

export function useChoice(
  items: readonly { value: string; disabled?: boolean }[],
  value?: string,
  defaultValue?: string,
  onValueChange?: (value: string) => void
) {
  const [local, setLocal] = useState(defaultValue)
  let index = items.findIndex((item) => item.value === (value ?? local))
  if (value === undefined && (index < 0 || items[index].disabled)) {
    index = items.findIndex((item) => !item.disabled)
  }
  function change(next: string) {
    if (value === undefined) setLocal(next)
    onValueChange?.(next)
  }
  return { current: value ?? items[index]?.value, index, change }
}

// Start a short blur only when the indicator actually moves. The same face
// stays mounted, so even a reversal midway through the blur is continuous.
export function softenSelection(event: TransitionEvent<HTMLSpanElement>) {
  if (event.target === event.currentTarget && event.nativeEvent.propertyName === 'transform')
    pulse(event.currentTarget, 'irMoving')
}

// Radix normally defers roving focus. A second arrow can then start from
// the previous item, or keyup can arrive before the radio is selected.
export function moveChoice(event: KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const group = event.currentTarget
  const enabled = Array.from(group.querySelectorAll<HTMLButtonElement>(':scope > button:enabled'))
  const index = enabled.findIndex((item) => item === event.target)
  if (index < 0) return
  event.preventDefault()
  event.stopPropagation()
  const step = (event.key === 'ArrowRight') !== group.matches(':dir(rtl)') ? 1 : -1
  const next =
    event.key === 'Home'
      ? enabled[0]
      : event.key === 'End'
        ? enabled.at(-1)!
        : enabled[(index + step + enabled.length) % enabled.length]

  // Commit the new checked/selected state before another arrow can reverse
  // the move. Radix compares against that state when deciding to activate.
  flushSync(() => {
    next.focus()
    // Tabs activate on focus. A radio needs a click to update the form too.
    if (next.matches('[role=tab]')) pulse(next)
    else if (next.getAttribute('aria-checked') !== 'true') next.click()
  })
}
