import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent, PointerEvent as ReactPointerEvent } from 'react'

const tapReleases = new WeakMap<HTMLElement, number>()
const moveReleases = new WeakMap<HTMLElement, number>()
const forwarding = new WeakSet<HTMLElement>()

// Repeated presses redirect the existing CSS transitions. Only the latest
// contact can release them, even when two events share a timestamp.
export function pulse(target: HTMLElement, marker: 'irTap' | 'irMoving' = 'irTap') {
  if (target.matches(':disabled, [aria-disabled=true], [data-disabled]:not([data-disabled=false])')) return
  const map = marker === 'irMoving' ? moveReleases : tapReleases
  window.clearTimeout(map.get(target))
  const timer = window.setTimeout(
    () => {
      map.delete(target)
      delete target.dataset[marker]
    },
    marker === 'irTap' && target.matches('button, a') ? 56 : marker === 'irMoving' ? 40 : 48
  )
  map.set(target, timer)
  target.dataset[marker] = String(timer)
}

// The default action of a key or label can dispatch another click in the
// same task. Expire the guard even when that default action is cancelled.
function expectClick(target: HTMLElement) {
  forwarding.add(target)
  window.setTimeout(() => forwarding.delete(target), 0)
}

// Use the physical press for every input. On touch, :active can start
// at lift and linger for 150 ms, long enough to produce a second pulse.
function hold(target: HTMLElement, id: string | number) {
  if (!target.dataset.irTap || !target.matches('button, a, label.ir-choice')) return
  const contact = new AbortController()
  const { signal } = contact
  const token = String(id)
  target.dataset.irHeld = token
  function release() {
    contact.abort()
    if (target.dataset.irHeld === token) delete target.dataset.irHeld
  }
  window.addEventListener('blur', release, { signal })
  window.addEventListener('pagehide', release, { signal })
  if (typeof id === 'string') {
    target.addEventListener('blur', release, { capture: true, signal })
    window.addEventListener(
      'keyup',
      (event) => {
        if (event.key === id) release()
      },
      { capture: true, signal }
    )
  } else {
    // No capture of the pointer itself. A scroll can still cancel the press.
    const end = (event: PointerEvent) => {
      if (event.pointerId === id) release()
    }
    // A fresh primary press also clears a lost release outside the window,
    // even on touch where each new touch gets a fresh pointerId.
    const fresh = (event: PointerEvent) => {
      if (event.pointerId === id || event.isPrimary) release()
    }
    window.addEventListener('pointerdown', fresh, { capture: true, signal })
    window.addEventListener('pointerup', end, { capture: true, signal })
    window.addEventListener('pointercancel', end, { capture: true, signal })
  }
}

const pointed = new WeakSet<Element>()

// A browser treats focus moved by script as keyboard focus, even when a mouse
// click caused it. Mark the control so it shows no focus edge until a key is used.
export function fromPointer(target: Element) {
  if (pointed.has(target)) return
  const contact = new AbortController()
  const options = { capture: true, signal: contact.signal }
  const clear = () => {
    contact.abort()
    pointed.delete(target)
    target.removeAttribute('data-ir-pointer')
  }
  pointed.add(target)
  target.setAttribute('data-ir-pointer', '')
  target.addEventListener('blur', clear, options)
  window.addEventListener('keydown', clear, options)
}

function keyContact(event: ReactKeyboardEvent<HTMLElement>) {
  const target = event.currentTarget
  if (event.target !== target && !(target instanceof HTMLLabelElement && target.control === event.target))
    return
  if (event.nativeEvent.isComposing) return

  const control = event.target as HTMLElement
  const enter = event.key === 'Enter' && !control.matches('[role=radio], [role=checkbox]')
  const space = event.key === ' ' && !control.matches('a')
  const open =
    (event.key === 'ArrowDown' && control.matches('[aria-haspopup=menu], [role=combobox]')) ||
    (event.key === 'ArrowUp' && control.matches('[role=combobox]'))
  if (!enter && !space && !open) return

  // Enter clicks on keydown, Space on keyup. Press feedback starts on
  // keydown in both cases, including triggers that open without a click.
  const down = event.type === 'keydown'
  if ((enter && down) || (space && !down)) expectClick(target)
  if (!down || event.repeat) return
  pulse(target)
  if (enter || space) hold(target, event.key)
}

function pointerContact(event: ReactPointerEvent<HTMLElement>) {
  if (event.button !== 0 || event.isPrimary === false) return
  const target = event.currentTarget
  fromPointer(target instanceof HTMLLabelElement && target.control ? target.control : target)
  pulse(target)
  hold(target, event.pointerId)
}

function clickContact(event: MouseEvent<HTMLElement>) {
  if (event.button !== 0) return
  const target = event.currentTarget
  // WebKit gives a forwarded label click the same detail as an AT click.
  if (target instanceof HTMLLabelElement && !target.control?.contains(event.target as Node)) {
    expectClick(target)
  } else if (forwarding.delete(target)) return
  if (event.detail === 0) pulse(target)
}

export const pressFeedback = {
  onPointerDownCapture: pointerContact,
  onKeyDownCapture: keyContact,
  onKeyUpCapture: keyContact,
  onClickCapture: clickContact,
}
