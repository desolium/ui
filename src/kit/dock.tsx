import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useValue, type ValueProps } from './shared'
import { pressFeedback } from './press'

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
  const [focused, setFocused] = useState(active || firstEnabled)
  const id = useId()
  const bar = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const blurCleanup = useRef<(() => void) | null>(null)
  const maxScale = Number.isFinite(magnify) ? Math.max(1, magnify) : 1.35

  function reset() {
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

  function update(clientX: number, clientY: number, pointerType: string) {
    if (pointerType !== 'mouse' && pointerType !== 'pen') return
    const el = bar.current
    if (!el || maxScale <= 1 || reducedMotion(el)) {
      reset()
      return
    }
    if (!blurCleanup.current && typeof window !== 'undefined') {
      const onBlur = () => reset()
      window.addEventListener('blur', onBlur)
      blurCleanup.current = () => window.removeEventListener('blur', onBlur)
    }
    const barRect = el.getBoundingClientRect()
    el.dataset.magnify = 'active'
    el.style.setProperty('--ir-dock-x', `${Math.round(clientX - barRect.left)}px`)
    const radius = 76
    for (let i = 0; i < items.length; i++) {
      const btn = buttons.current[i]
      if (!btn) continue
      if (btn.disabled) {
        btn.style.setProperty('--ir-dock-scale', '1')
        btn.style.setProperty('--ir-dock-lift', '0')
        btn.style.removeProperty('--ir-dock-z')
        continue
      }
      const rect = btn.getBoundingClientRect()
      const dx = Math.abs(clientX - (rect.left + rect.width / 2))
      const dy = Math.abs(clientY - (rect.top + rect.height / 2))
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

  useEffect(() => {
    buttons.current.length = items.length
    if (maxScale <= 1) reset()
  }, [items.length, maxScale])

  useEffect(() => () => reset(), [])

  if (!items.length) return null

  let tabStop = items.findIndex((item) => !item.disabled && item.value === focused)
  if (tabStop < 0) tabStop = items.findIndex((item) => !item.disabled && item.value === active)
  if (tabStop < 0) tabStop = items.findIndex((item) => !item.disabled)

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
    setFocused(items[next].value)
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
            onFocus={() => setFocused(item.value)}
            onClick={() => setActive(item.value)}
          >
            <span className="ir-dock-face">
              <span className="ir-dock-icon" aria-hidden>
                {item.icon}
              </span>
              {hasBadge && (
                <span id={badgeId} className="ir-dock-badge">
                  {item.badge! > 99 ? '99+' : item.badge}
                </span>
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
