import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { clamp, flatColor, holdSelection, seeThrough, type ValueProps } from './shared'
import { pressFeedback } from './press'
import { respond } from './respond'

interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

interface Hsva {
  h: number
  s: number
  v: number
  a: number
}

const FALLBACK_HEX = '#000000'
const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

function parseHex(raw: string): Rgba | null {
  const match = HEX_PATTERN.exec(raw.trim())
  if (!match) return null
  const hex = match[1]
  if (hex.length === 3 || hex.length === 4) {
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
      a: hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1,
    }
  }
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
    a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
  }
}

function hexByte(value: number) {
  return Math.round(clamp(value, 0, 255))
    .toString(16)
    .padStart(2, '0')
}

function formatHex(rgba: Rgba, alpha: boolean) {
  const base = '#' + hexByte(rgba.r) + hexByte(rgba.g) + hexByte(rgba.b)
  return alpha ? base + hexByte(rgba.a * 255) : base
}

function normalizeHex(raw: string, alpha: boolean) {
  const parsed = parseHex(raw)
  return parsed ? formatHex(parsed, alpha) : null
}

function rgbaToHsva({ r, g, b, a }: Rgba, fallback?: Hsva): Hsva {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  const v = max
  const s = max === 0 ? (fallback?.s ?? 0) : d / max
  let h = fallback?.h ?? 0
  if (d !== 0) {
    if (max === rn) h = (((gn - bn) / d + (gn < bn ? 6 : 0)) * 60) % 360
    else if (max === gn) h = ((bn - rn) / d + 2) * 60
    else h = ((rn - gn) / d + 4) * 60
  }
  return { h, s, v, a: clamp(a) }
}

function hsvaToRgba({ h, s, v, a }: Hsva): Rgba {
  const hue = ((h % 360) + 360) % 360
  const c = v * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = v - c
  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (hue < 60) [r1, g1, b1] = [c, x, 0]
  else if (hue < 120) [r1, g1, b1] = [x, c, 0]
  else if (hue < 180) [r1, g1, b1] = [0, c, x]
  else if (hue < 240) [r1, g1, b1] = [0, x, c]
  else if (hue < 300) [r1, g1, b1] = [x, 0, c]
  else [r1, g1, b1] = [c, 0, x]
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
    a: clamp(a),
  }
}

function hsvaToHex(hsv: Hsva, alpha: boolean) {
  return formatHex(hsvaToRgba(hsv), alpha)
}

function parseToHsva(raw: string, alpha: boolean, fallback?: Hsva): Hsva {
  const parsed = parseHex(raw)
  if (!parsed) return fallback ?? { h: 0, s: 0, v: 0, a: 1 }
  return rgbaToHsva(alpha ? parsed : { ...parsed, a: 1 }, fallback)
}

function usePointerSurface(
  update: (rect: DOMRect, clientX: number, clientY: number) => void,
  disabled?: boolean,
) {
  const updateRef = useRef(update)
  updateRef.current = update
  const stateRef = useRef<{
    pointerId: number
    target: HTMLElement
    rect: DOMRect
    pending: { x: number; y: number } | null
    raf: number
  } | null>(null)

  const stop = useCallback((flush: boolean) => {
    const active = stateRef.current
    if (!active) return
    if (active.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
    const pending = flush ? active.pending : null
    active.pending = null
    delete active.target.dataset.dragging
    stateRef.current = null
    if (pending) updateRef.current(active.rect, pending.x, pending.y)
  }, [])

  useEffect(() => {
    if (!disabled) return
    const active = stateRef.current
    stop(false)
    if (active && active.target.hasPointerCapture(active.pointerId)) {
      try {
        active.target.releasePointerCapture(active.pointerId)
      } catch {
        // Already released.
      }
    }
  }, [disabled, stop])

  useEffect(() => () => stop(false), [stop])

  return {
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (disabled || e.button !== 0 || !e.isPrimary) return
      const target = e.currentTarget
      try {
        target.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic pointer events cannot be captured.
      }
      holdSelection(target)
      target.dataset.dragging = 'true'
      const rect = target.getBoundingClientRect()
      stateRef.current = {
        pointerId: e.pointerId,
        target,
        rect,
        pending: null,
        raf: 0,
      }
      updateRef.current(rect, e.clientX, e.clientY)
    },
    onPointerMove(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (disabled || !e.isPrimary || !active || active.pointerId !== e.pointerId) return
      active.pending = { x: e.clientX, y: e.clientY }
      if (!active.raf) {
        active.raf = requestAnimationFrame(() => {
          const current = stateRef.current
          if (!current) return
          current.raf = 0
          const pt = current.pending
          current.pending = null
          if (pt) updateRef.current(current.rect, pt.x, pt.y)
        })
      }
    },
    onPointerUp(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (!active || active.pointerId !== e.pointerId) return
      stop(true)
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    },
    onPointerCancel(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (!active || active.pointerId !== e.pointerId) return
      stop(false)
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    },
    onLostPointerCapture(e: ReactPointerEvent<HTMLElement>) {
      const active = stateRef.current
      if (!active || active.pointerId !== e.pointerId) return
      stop(false)
    },
  }
}

function stripRatio(box: DOMRect, clientX: number) {
  const inset = 8
  const span = box.width - inset * 2
  if (span <= 0) return 0
  return clamp((clientX - box.left - inset) / span)
}

export interface ColorPickerProps extends ValueProps<string> {
  label: string
  alpha?: boolean
  swatches?: readonly string[]
  disabled?: boolean
  name?: string
}

export function ColorPicker({
  label,
  value,
  defaultValue,
  onValueChange,
  alpha = false,
  swatches,
  disabled,
  name,
}: ColorPickerProps) {
  const [hsv, setHsv] = useState<Hsva>(() =>
    parseToHsva(value ?? defaultValue ?? FALLBACK_HEX, alpha),
  )
  const [draft, setDraft] = useState<string | null>(null)
  const [refused, setRefused] = useState(false)
  const [notice, setNotice] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const hexRef = useRef<HTMLDivElement>(null)
  const refuseTimerRef = useRef<number | undefined>(undefined)
  const lastNoticeRef = useRef('')

  useEffect(() => () => window.clearTimeout(refuseTimerRef.current), [])

  useEffect(() => {
    if (!disabled) return
    setDraft(null)
    rootRef.current?.querySelectorAll<HTMLElement>('[data-dragging]').forEach((el) => {
      delete el.dataset.dragging
    })
  }, [disabled])

  const externalHex = value !== undefined ? normalizeHex(value, alpha) : null
  const localHex = hsvaToHex(hsv, alpha)
  const outOfSync = externalHex !== null && externalHex !== localHex
  const activeHsv = outOfSync ? parseToHsva(externalHex, alpha, hsv) : hsv
  const activeHex = externalHex ?? localHex
  const opaqueHex = hsvaToHex(activeHsv, false)

  // Keep latest HSV in a ref so rapid pointer events never read a stale closure.
  const latestRef = useRef(activeHsv)
  latestRef.current = activeHsv

  useEffect(() => {
    if (externalHex === null) return
    setHsv((prev) =>
      hsvaToHex(prev, alpha) === externalHex ? prev : parseToHsva(externalHex, alpha, prev),
    )
  }, [externalHex, alpha])

  function commit(next: Hsva) {
    if (disabled) return
    const prevHex = hsvaToHex(latestRef.current, alpha)
    const nextHex = hsvaToHex(next, alpha)
    latestRef.current = next
    setHsv(next)
    setDraft(null)
    if (nextHex !== prevHex) onValueChange?.(nextHex)
  }

  function commitHex() {
    if (draft === null) return
    const raw = draft
    const parsed = parseHex(raw)
    setDraft(null)
    if (disabled) return
    if (!parsed) {
      respond(hexRef.current, 'refuse')
      setRefused(true)
      const message = 'Invalid hex color, restored ' + activeHex
      const nextNotice = message === lastNoticeRef.current ? message + '\u200b' : message
      lastNoticeRef.current = nextNotice
      setNotice(nextNotice)
      window.clearTimeout(refuseTimerRef.current)
      refuseTimerRef.current = window.setTimeout(() => setRefused(false), 1200)
      return
    }
    window.clearTimeout(refuseTimerRef.current)
    setRefused(false)
    setNotice('')
    const normalized = alpha ? parsed : { ...parsed, a: 1 }
    commit(rgbaToHsva(normalized, latestRef.current))
  }

  const fieldDrag = usePointerSurface((box, clientX, clientY) => {
    const s = box.width > 0 ? clamp((clientX - box.left) / box.width) : 0
    const v = box.height > 0 ? clamp(1 - (clientY - box.top) / box.height) : 0
    commit({ ...latestRef.current, s, v })
  }, disabled)

  const hueDrag = usePointerSurface((box, clientX) => {
    commit({ ...latestRef.current, h: stripRatio(box, clientX) * 360 })
  }, disabled)

  const alphaDrag = usePointerSurface((box, clientX) => {
    commit({ ...latestRef.current, a: stripRatio(box, clientX) })
  }, disabled)

  const normalizedSwatches = useMemo(() => {
    if (!swatches || swatches.length === 0) return []
    const list: { key: string; swatch: string; normalized: string; clear: true | undefined; fill: string }[] = []
    for (let index = 0; index < swatches.length; index++) {
      const swatch = swatches[index]
      const normalized = normalizeHex(swatch, alpha)
      if (!normalized) continue
      list.push({
        key: `${swatch}-${index}`,
        swatch,
        normalized,
        clear: seeThrough(normalized) || undefined,
        fill: flatColor(normalized),
      })
    }
    return list
  }, [swatches, alpha])

  const satPct = Math.round(activeHsv.s * 100)
  const valPct = Math.round(activeHsv.v * 100)
  const hueDeg = Math.round(activeHsv.h)
  const alphaPct = Math.round(activeHsv.a * 100)

  return (
    <div
      ref={rootRef}
      className="iris ir-color-picker"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      {name && <input type="hidden" name={name} value={activeHex} disabled={disabled} />}
      <div className="ir-row">
        <span className="ir-color-picker-label">{label}</span>
        {alpha && <span className="ir-value">{alphaPct}%</span>}
      </div>

      <div
        className="ir-color-picker-field"
        style={
          {
            '--ir-h': activeHsv.h,
            '--ir-s': activeHsv.s,
            '--ir-v': activeHsv.v,
          } as CSSProperties
        }
        {...fieldDrag}
      >
        <span className="ir-color-picker-plane" aria-hidden />
        <span
          className="ir-color-picker-thumb"
          aria-hidden
          style={{ backgroundColor: opaqueHex }}
        />
        <input
          type="range"
          className="ir-color-picker-range"
          min={0}
          max={100}
          step={1}
          value={satPct}
          disabled={disabled}
          aria-label={label + ' saturation'}
          aria-valuetext={satPct + '%'}
          onChange={(e) => commit({ ...latestRef.current, s: clamp(e.target.valueAsNumber / 100) })}
        />
        <input
          type="range"
          className="ir-color-picker-range"
          min={0}
          max={100}
          step={1}
          value={valPct}
          disabled={disabled}
          aria-label={label + ' brightness'}
          aria-valuetext={valPct + '%'}
          onChange={(e) => commit({ ...latestRef.current, v: clamp(e.target.valueAsNumber / 100) })}
        />
      </div>

      <div className="ir-color-picker-strips">
        <div className="ir-color-picker-strip ir-color-picker-hue" {...hueDrag}>
          <span className="ir-color-picker-bar" aria-hidden />
          <span
            className="ir-color-picker-thumb"
            aria-hidden
            style={
              {
                '--ir-pos': activeHsv.h / 360,
                backgroundColor: `hsl(${activeHsv.h} 100% 50%)`,
              } as CSSProperties
            }
          />
          <input
            type="range"
            className="ir-color-picker-range"
            min={0}
            max={360}
            step={1}
            value={hueDeg}
            disabled={disabled}
            aria-label={label + ' hue'}
            aria-valuetext={hueDeg + '°'}
            onChange={(e) => commit({ ...latestRef.current, h: clamp(e.target.valueAsNumber, 0, 360) })}
          />
        </div>

        {alpha && (
          <div className="ir-color-picker-strip ir-color-picker-alpha" {...alphaDrag}>
            <span
              className="ir-color-picker-bar"
              aria-hidden
              style={{ '--ir-opaque': opaqueHex } as CSSProperties}
            />
            <span
              className="ir-color-picker-thumb"
              aria-hidden
              style={
                {
                  '--ir-pos': activeHsv.a,
                  backgroundColor: activeHex,
                } as CSSProperties
              }
            />
            <input
              type="range"
              className="ir-color-picker-range"
              min={0}
              max={100}
              step={1}
              value={alphaPct}
              disabled={disabled}
              aria-label={label + ' opacity'}
              aria-valuetext={alphaPct + '%'}
              onChange={(e) => commit({ ...latestRef.current, a: clamp(e.target.valueAsNumber / 100) })}
            />
          </div>
        )}
      </div>

      <div className="ir-color-picker-controls">
        <div
          ref={hexRef}
          className="ir-color-picker-hex"
          data-disabled={disabled || undefined}
          data-refused={refused || undefined}
        >
          <span
            className="ir-color-picker-preview"
            data-clear={seeThrough(activeHex) || undefined}
            style={{ '--ir-fill': flatColor(activeHex) } as CSSProperties}
            aria-hidden
          />
          <input
            type="text"
            value={draft ?? activeHex}
            disabled={disabled}
            spellCheck={false}
            autoComplete="off"
            aria-label={label + ' hex'}
            onFocus={() => setDraft(activeHex)}
            onChange={(e) => {
              setDraft(e.target.value)
              if (refused) setRefused(false)
              if (notice) setNotice('')
            }}
            onBlur={commitHex}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitHex()
              } else if (e.key === 'Escape' && draft !== null && draft !== activeHex) {
                e.preventDefault()
                e.stopPropagation()
                setDraft(null)
              }
            }}
          />
        </div>

        {normalizedSwatches.length > 0 && (
          <div className="ir-color-picker-swatches" role="group" aria-label={label + ' swatches'}>
            {normalizedSwatches.map(({ key, swatch, normalized, clear, fill }) => {
              const selected = normalized === activeHex
              return (
                <button
                  key={key}
                  type="button"
                  {...pressFeedback}
                  className="ir-color-picker-swatch"
                  disabled={disabled}
                  aria-label={'Select ' + normalized}
                  aria-pressed={selected}
                  onClick={() => {
                    const parsed = parseHex(swatch)
                    if (!parsed) return
                    commit(rgbaToHsva(alpha ? parsed : { ...parsed, a: 1 }, latestRef.current))
                  }}
                >
                  <span
                    className="ir-color-picker-chip"
                    data-clear={clear}
                    style={{ '--ir-fill': fill } as CSSProperties}
                  />
                </button>
              )
            })}
          </div>
        )}
      </div>
      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}
