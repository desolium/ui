import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useValue, type ValueProps } from './shared'
import { pressFeedback } from './press'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface DockItem {
  value: string
  label: string
  icon: ReactNode
  badge?: number
  disabled?: boolean
}

export interface DockProps extends ValueProps<string> {
  label: string
  items: readonly DockItem[]
  magnify?: number
}

function reducedMotion(el: HTMLElement | null) {
  return (
    Boolean(el?.closest('[data-motion="reduced"]')) ||
    (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
}

export function Dock({ label, items = [], magnify = 1.35, ...props }: DockProps) {
  const firstEnabled = items.find((item) => !item.disabled)?.value ?? ''
  const [active, setActive] = useValue(props, firstEnabled)
  const focusedRef = useRef(active || firstEnabled)
  const tabStopRef = useRef(0)
  const id = useId()
  const bar = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const blurCleanup = useRef<(() => void) | null>(null)
  const rafRef = useRef(0)
  const pointerRef = useRef<{ x: number; y: number } | null>(null)
  const magnifyingRef = useRef(false)
  const lastXRef = useRef<number | null>(null)
  const maxScale = Number.isFinite(magnify) ? Math.max(1, magnify) : 1.35

  function reset() {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    pointerRef.current = null
    if (!magnifyingRef.current) return
    magnifyingRef.current = false
    lastXRef.current = null
    blurCleanup.current?.()
    blurCleanup.current = null
    const el = bar.current
    if (el) {
      delete el.dataset.magnify
      el.style.removeProperty('--ir-dock-x')
    }
    for (const btn of buttons.current) {
      if (!btn) continue
      btn.style.removeProperty('--ir-dock-scale')
      btn.style.removeProperty('--ir-dock-lift')
      btn.style.removeProperty('--ir-dock-z')
    }
  }

  function flushMagnify() {
    rafRef.current = 0
    const point = pointerRef.current
    const el = bar.current
    if (!point || !el || maxScale <= 1 || reducedMotion(el)) {
      reset()
      return
    }
    if (!blurCleanup.current && typeof window !== 'undefined') {
      const onBlur = () => reset()
      window.addEventListener('blur', onBlur)
      blurCleanup.current = () => window.removeEventListener('blur', onBlur)
    }
    // Batch all geometry reads before mutating any styles to avoid layout thrashing.
    const barRect = el.getBoundingClientRect()
    const count = buttons.current.length
    const rects: (DOMRect | null)[] = new Array(count)
    for (let i = 0; i < count; i++) {
      const btn = buttons.current[i]
      rects[i] = btn && !btn.disabled ? btn.getBoundingClientRect() : null
    }

    magnifyingRef.current = true
    if (el.dataset.magnify !== 'active') el.dataset.magnify = 'active'
    const dockX = Math.round(point.x - barRect.left)
    if (lastXRef.current !== dockX) {
      lastXRef.current = dockX
      el.style.setProperty('--ir-dock-x', `${dockX}px`)
    }
    const radius = 76
    for (let i = 0; i < count; i++) {
      const btn = buttons.current[i]
      if (!btn) continue
      const rect = rects[i]
      if (!rect) {
        btn.style.setProperty('--ir-dock-scale', '1')
        btn.style.setProperty('--ir-dock-lift', '0')
        btn.style.removeProperty('--ir-dock-z')
        continue
      }
      const dx = Math.abs(point.x - (rect.left + rect.width / 2))
      const dy = Math.abs(point.y - (rect.top + rect.height / 2))
      const dist = dy > rect.height / 2 ? Math.hypot(dx, dy) : dx
      const falloff = dist < radius ? 0.5 * (1 + Math.cos((Math.PI * dist) / radius)) : 0
      const scale = 1 + (maxScale - 1) * falloff
      const lift = (scale - 1) * 10
      btn.style.setProperty('--ir-dock-scale', scale.toFixed(4))
      btn.style.setProperty('--ir-dock-lift', lift.toFixed(2))
      if (falloff > 0.01) btn.style.setProperty('--ir-dock-z', String(1 + Math.round(falloff * 10)))
      else btn.style.removeProperty('--ir-dock-z')
    }
  }

  function update(clientX: number, clientY: number, pointerType: string) {
    if (pointerType !== 'mouse' && pointerType !== 'pen') return
    if (maxScale <= 1) {
      reset()
      return
    }
    pointerRef.current = { x: clientX, y: clientY }
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(flushMagnify)
    }
  }

  let tabStop = items.findIndex((item) => !item.disabled && item.value === focusedRef.current)
  if (tabStop < 0) tabStop = items.findIndex((item) => !item.disabled && item.value === active)
  if (tabStop < 0) tabStop = items.findIndex((item) => !item.disabled)

  useBeforePaint(() => {
    buttons.current.length = items.length
    tabStopRef.current = tabStop
    if (tabStop >= 0 && items[tabStop]) focusedRef.current = items[tabStop].value
    if (maxScale <= 1) reset()
  }, [items, tabStop, maxScale])

  useEffect(() => () => reset(), [])

  if (!items.length) return null

  function setTabStop(index: number, value: string) {
    focusedRef.current = value
    const prev = tabStopRef.current
    if (prev !== index) {
      const prevBtn = buttons.current[prev]
      if (prevBtn) prevBtn.tabIndex = -1
      const nextBtn = buttons.current[index]
      if (nextBtn) nextBtn.tabIndex = 0
      tabStopRef.current = index
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    const enabled = items.map((item, idx) => (item.disabled ? -1 : idx)).filter((idx) => idx >= 0)
    if (!enabled.length) return
    const current = buttons.current.indexOf(e.target as HTMLButtonElement)
    const pos = enabled.indexOf(current)
    if (pos < 0) return
    e.preventDefault()
    const rtl = Boolean(bar.current?.matches(':dir(rtl)'))
    const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1
    const next =
      e.key === 'Home'
        ? enabled[0]
        : e.key === 'End'
          ? enabled[enabled.length - 1]
          : enabled[(pos + step + enabled.length) % enabled.length]
    setTabStop(next, items[next].value)
    buttons.current[next]?.focus()
  }

  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label={label}
      aria-orientation="horizontal"
      className="iris ir-dock"
      onKeyDown={onKeyDown}
      onPointerMove={(e) => update(e.clientX, e.clientY, e.pointerType)}
      onPointerLeave={reset}
      onPointerCancel={reset}
    >
      {items.map((item, i) => {
        const selected = active === item.value
        const hasBadge = item.badge !== undefined && Number.isFinite(item.badge) && item.badge > 0
        const badgeId = hasBadge ? `${id}-b-${i}` : undefined
        return (
          <button
            key={item.value}
            ref={(node) => {
              buttons.current[i] = node
            }}
            type="button"
            {...pressFeedback}
            className="ir-dock-item"
            disabled={item.disabled}
            tabIndex={i === tabStop ? 0 : -1}
            aria-label={item.label}
            aria-describedby={badgeId}
            aria-pressed={selected}
            onFocus={() => setTabStop(i, item.value)}
            onClick={() => setActive(item.value)}
          >
            <span className="ir-dock-face">
              <span className="ir-dock-icon" aria-hidden>
                {item.icon}
              </span>
              {hasBadge && (
                <>
                  <span
                    className="ir-dock-badge"
                    aria-hidden="true"
                    data-badge={item.badge! > 99 ? '99+' : String(item.badge)}
                  />
                  <span id={badgeId} className="ir-sr">
                    {item.badge! > 99 ? '99+' : item.badge}
                  </span>
                </>
              )}
            </span>
            <span className="ir-dock-dot" aria-hidden />
            <span className="ir-dock-tip" aria-hidden="true">
              {item.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
