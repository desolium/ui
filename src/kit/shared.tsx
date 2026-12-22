import { useCallback, useRef, useState, type ComponentPropsWithRef, type ReactNode } from 'react'
import { pressFeedback } from './press'

export interface ValueProps<T> {
  value?: T
  defaultValue?: T
  onValueChange?: (value: T) => void
}

const UNSET = Symbol('unset')

export function useValue<T>({ value, defaultValue, onValueChange }: ValueProps<T>, fallback: T) {
  const [local, setLocal] = useState(defaultValue ?? fallback)
  const current = value ?? local
  const latestRef = useRef(current)
  latestRef.current = current
  const pendingControlledRef = useRef<T | typeof UNSET>(UNSET)
  pendingControlledRef.current = UNSET
  const controlledRef = useRef(value !== undefined)
  controlledRef.current = value !== undefined
  const onChangeRef = useRef(onValueChange)
  onChangeRef.current = onValueChange

  const change = useCallback((next: T) => {
    const baseline =
      controlledRef.current && pendingControlledRef.current !== UNSET
        ? pendingControlledRef.current
        : latestRef.current
    if (Object.is(baseline, next)) return
    if (!controlledRef.current) {
      latestRef.current = next
      setLocal(next)
    } else {
      pendingControlledRef.current = next
      queueMicrotask(() => {
        if (Object.is(pendingControlledRef.current, next)) {
          pendingControlledRef.current = UNSET
        }
      })
    }
    onChangeRef.current?.(next)
  }, [])
  return [current, change] as const
}

/** `medium` is the 40 px form control. `small` is the 32 px control for toolbars and dense rows. */
export type ControlSize = 'small' | 'medium'

// Color is opt-in. Without a tone everything stays monochrome.
export type Tone = 'info' | 'positive' | 'caution' | 'critical'

/** A hex color that needs a checkerboard behind it to show what it lets through. */
export const seeThrough = (hex: string) => hex.length === 9 && !/ff$/i.test(hex)
/** A single color as a background image, so it can share an element with the checkerboard. */
export const flatColor = (color: string) => `linear-gradient(${color}, ${color})`

export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))

/* Safari selects page text as a captured drag passes over it. Call this when a
   drag begins to hold selection still until the pointer lifts. Focus is untouched. */
export function holdSelection(target: Element) {
  const page = target.ownerDocument
  const view = page.defaultView
  const stop = (event: Event) => event.preventDefault()
  const ends = ['pointerup', 'pointercancel'] as const
  let released = false
  const release = () => {
    if (released) return
    released = true
    page.removeEventListener('selectstart', stop)
    for (const end of ends) page.removeEventListener(end, release, true)
    view?.removeEventListener('blur', release)
    view?.removeEventListener('pagehide', release)
  }
  page.addEventListener('selectstart', stop)
  for (const end of ends) page.addEventListener(end, release, true)
  view?.addEventListener('blur', release)
  view?.addEventListener('pagehide', release)
  return release
}

export function ActionKey({ children, className = '', ...props }: ComponentPropsWithRef<'button'>) {
  return (
    <button type="button" {...pressFeedback} {...props} className={'iris ir-action ' + className}>
      <span>{children}</span>
    </button>
  )
}
export function Readout({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="ir-row">
      <span>{label}</span>
      <span className="ir-value">{children}</span>
    </div>
  )
}
