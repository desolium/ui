import { useEffect, useState } from 'react'
import * as Portal from 'radix-ui/portal'

// Inherit scoped data-theme / data-motion when portaling out of a themed subtree,
// while leaving document-level attributes untouched so live theme toggles still apply.
function readScopedAttr(el: Element | null | undefined, attr: string) {
  if (!el) return null
  const host = el.closest(`[${attr}]`)
  const doc = el.ownerDocument
  if (!host || host === doc.documentElement || host === doc.body) return null
  return host.getAttribute(attr)
}

const scopedNodes = new WeakMap<HTMLElement, Element | null>()

function setAttrIfChanged(target: HTMLElement, attr: string, value: string | null) {
  if (value) {
    if (target.getAttribute(attr) !== value) target.setAttribute(attr, value)
  } else if (target.hasAttribute(attr)) {
    target.removeAttribute(attr)
  }
}

export function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const doc = target.ownerDocument
  const origin = source?.isConnected ? source : doc.activeElement
  if (origin && target.contains(origin)) return
  const key = origin ?? null
  if (scopedNodes.has(target) && scopedNodes.get(target) === key) return
  scopedNodes.set(target, key)
  setAttrIfChanged(target, 'data-theme', readScopedAttr(origin, 'data-theme'))
  setAttrIfChanged(target, 'data-motion', readScopedAttr(origin, 'data-motion'))
}

function prefersReduced(el: Element | null | undefined) {
  if (typeof window === 'undefined') return true
  if (el?.closest('[data-motion="reduced"]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

// Keep the backdrop fade without holding Radix's RemoveScroll lock past close.
export function ModalBackdropFade({
  open,
  sourceRef,
  from,
}: {
  open: boolean
  sourceRef: { current: Element | null }
  /** Opacity a drag had dimmed the live backdrop to when it closed. */
  from?: { current: string }
}) {
  const [prevOpen, setPrevOpen] = useState(open)
  const [fading, setFading] = useState(false)

  if (prevOpen !== open) {
    setPrevOpen(open)
    if (prevOpen && !open && !prefersReduced(sourceRef.current)) {
      setFading(true)
    } else if (open && fading) {
      setFading(false)
    }
  }

  useEffect(() => {
    if (!fading) return
    const timer = window.setTimeout(() => setFading(false), 180)
    return () => window.clearTimeout(timer)
  }, [fading])

  if (!fading) return null
  return (
    <Portal.Root asChild>
      <div
        ref={(node) => {
          applyScopedContext(node, sourceRef.current)
          if (node && from?.current) node.style.opacity = from.current
        }}
        aria-hidden="true"
        className="iris ir-backdrop ir-backdrop-out"
        onAnimationEnd={() => setFading(false)}
      />
    </Portal.Root>
  )
}
