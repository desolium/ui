import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { flushSync } from 'react-dom'
import Check from 'lucide-react/icons/check'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, flatColor, seeThrough, type ControlSize, type ValueProps } from './shared'

export interface SwatchOption {
  value: string
  label: string
  /** CSS color, hex (`#rgb`, `#rrggbb`, `#rrggbbaa`), gradient or `'transparent'`. Defaults to `value`. */
  color?: string
  /** Optional short value readout shown beside the active swatch name. */
  detail?: string
  disabled?: boolean
}

export interface SwatchPickerProps extends ValueProps<string> {
  label: string
  options: readonly SwatchOption[]
  columns?: number
  size?: ControlSize
  disabled?: boolean
  name?: string
}

interface ParsedColor {
  r: number
  g: number
  b: number
  a: number
}

const HEX_SHORT = /^#([0-9a-f]{3,4})$/i
const HEX_LONG = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i
const RGB_FN =
  /^rgba?\(\s*([\d.]+)(%?)\s*[,\s]\s*([\d.]+)(%?)\s*[,\s]\s*([\d.]+)(%?)(?:\s*[,/]\s*([\d.]+)(%)?)?\s*\)$/i
const HSL_FN =
  /^hsla?\(\s*(-?[\d.]+)(deg|rad|grad|turn)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+)(%)?)?\s*\)$/i
const SLASH_ALPHA = /\/\s*([\d.]+)(%)?\s*\)/

function parseAlpha(raw: string | undefined, isPercent: boolean) {
  if (raw === undefined) return 1
  return isPercent ? clamp(parseFloat(raw) / 100) : clamp(parseFloat(raw))
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] =
    hue < 60
      ? [c, x, 0]
      : hue < 120
        ? [x, c, 0]
        : hue < 180
          ? [0, c, x]
          : hue < 240
            ? [0, x, c]
            : hue < 300
              ? [x, 0, c]
              : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function parseColor(raw: string): ParsedColor | null {
  const value = raw.trim().toLowerCase()
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }

  const shortMatch = HEX_SHORT.exec(value)
  if (shortMatch) {
    const hex = shortMatch[1]
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
      a: hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1,
    }
  }

  const longMatch = HEX_LONG.exec(value)
  if (longMatch) {
    const hex = longMatch[1]
    const alpha = longMatch[2]
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: alpha ? parseInt(alpha, 16) / 255 : 1,
    }
  }

  const rgbMatch = RGB_FN.exec(value)
  if (rgbMatch) {
    const channel = (num: string, pct: string) =>
      clamp(pct === '%' ? parseFloat(num) * 2.55 : parseFloat(num), 0, 255)
    return {
      r: channel(rgbMatch[1], rgbMatch[2]),
      g: channel(rgbMatch[3], rgbMatch[4]),
      b: channel(rgbMatch[5], rgbMatch[6]),
      a: parseAlpha(rgbMatch[7], rgbMatch[8] === '%'),
    }
  }

  const hslMatch = HSL_FN.exec(value)
  if (hslMatch) {
    let deg = parseFloat(hslMatch[1])
    if (hslMatch[2] === 'rad') deg = (deg * 180) / Math.PI
    else if (hslMatch[2] === 'grad') deg *= 0.9
    else if (hslMatch[2] === 'turn') deg *= 360
    const [r, g, b] = hslToRgb(
      deg,
      clamp(parseFloat(hslMatch[3]) / 100),
      clamp(parseFloat(hslMatch[4]) / 100)
    )
    return { r, g, b, a: parseAlpha(hslMatch[5], hslMatch[6] === '%') }
  }

  return null
}

function isTranslucent(raw: string, parsed: ParsedColor | null) {
  const trimmed = raw.trim()
  if (seeThrough(trimmed)) return true
  if (parsed && parsed.a < 0.999) return true
  if (/\btransparent\b/i.test(trimmed)) return true
  const slash = SLASH_ALPHA.exec(trimmed)
  if (slash) {
    const alpha = parseAlpha(slash[1], slash[2] === '%')
    if (alpha < 0.999) return true
  }
  return false
}

function relativeLuminance({ r, g, b }: ParsedColor) {
  const linear = (channel: number) => {
    const s = channel / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

function checkContrast(parsed: ParsedColor | null): 'dark' | 'light' | 'badge' {
  if (!parsed || parsed.a < 0.65) return 'badge'
  return relativeLuminance(parsed) >= 0.26 ? 'dark' : 'light'
}

function fillValue(raw: string) {
  const trimmed = raw.trim()
  return /gradient\(/i.test(trimmed) ? trimmed : flatColor(trimmed)
}

export function SwatchPicker({
  label,
  options,
  columns,
  size = 'medium',
  disabled = false,
  name,
  value,
  defaultValue,
  onValueChange,
}: SwatchPickerProps) {
  const labelId = useId()
  const [local, setLocal] = useState<string | undefined>(() => {
    if (defaultValue !== undefined) return defaultValue
    return options.find((option) => !option.disabled)?.value
  })

  const current = value !== undefined ? value : local
  const parsedOptions = useMemo(
    () =>
      options.map((option) => {
        const swatchColor = option.color ?? option.value
        const parsed = parseColor(swatchColor)
        return {
          option,
          clear: isTranslucent(swatchColor, parsed),
          contrast: checkContrast(parsed),
          fill: fillValue(swatchColor),
          tooltip: option.detail ? `${option.label} (${option.detail})` : option.label,
        }
      }),
    [options]
  )
  const activeOption = options.find((option) => option.value === current) ?? null
  const enabledOptions = useMemo(
    () => (disabled ? [] : options.filter((option) => !option.disabled)),
    [options, disabled]
  )
  const focusValue =
    activeOption && !disabled && !activeOption.disabled
      ? activeOption.value
      : (enabledOptions[0]?.value ?? null)

  const [readoutState, setReadoutState] = useState({ current, changes: 0 })
  if (readoutState.current !== current) {
    setReadoutState({ current, changes: readoutState.changes + 1 })
  }

  const buttonRefs = useRef(new Map<string, HTMLButtonElement>())
  const checkRefs = useRef(new Map<string, HTMLSpanElement>())
  const pendingPopRef = useRef<string | null>(null)
  const pendingTimerRef = useRef(0)

  const cols =
    typeof columns === 'number' && Number.isFinite(columns) && columns >= 1
      ? Math.min(12, Math.floor(columns))
      : Math.max(1, Math.min(options.length || 1, 6))

  useEffect(() => {
    if (pendingPopRef.current !== null && pendingPopRef.current === current) {
      pendingPopRef.current = null
      window.clearTimeout(pendingTimerRef.current)
      respond(checkRefs.current.get(current), 'pop')
    }
  }, [current])

  useEffect(() => () => window.clearTimeout(pendingTimerRef.current), [])

  function selectSwatch(option: SwatchOption) {
    if (disabled || option.disabled || option.value === current) return
    pendingPopRef.current = option.value
    window.clearTimeout(pendingTimerRef.current)
    pendingTimerRef.current = window.setTimeout(() => {
      pendingPopRef.current = null
    }, 0)
    if (value === undefined) setLocal(option.value)
    onValueChange?.(option.value)
  }

  function moveInGrid(event: KeyboardEvent<HTMLButtonElement>, option: SwatchOption) {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      return
    }
    if (enabledOptions.length < 2) return

    const currentEnabledIndex = enabledOptions.findIndex((item) => item.value === option.value)
    if (currentEnabledIndex < 0) return

    event.preventDefault()
    const rtl = event.currentTarget.matches(':dir(rtl)')
    let nextOption: SwatchOption | undefined

    if (event.key === 'Home') {
      nextOption = enabledOptions[0]
    } else if (event.key === 'End') {
      nextOption = enabledOptions[enabledOptions.length - 1]
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
      nextOption =
        enabledOptions[(currentEnabledIndex + step + enabledOptions.length) % enabledOptions.length]
    } else {
      // ArrowUp / ArrowDown: resolve visual rows so narrow responsive column counts stay accurate.
      const dir = event.key === 'ArrowDown' ? 1 : -1
      const entries = enabledOptions.map((item) => {
        const node = buttonRefs.current.get(item.value)
        const rect = node?.getBoundingClientRect()
        return {
          option: item,
          optionIndex: options.indexOf(item),
          top: rect?.top ?? 0,
          centerX: rect ? rect.left + rect.width / 2 : 0,
          measured: Boolean(rect && rect.width > 0),
        }
      })

      const hasLayout = entries.every((entry) => entry.measured)
      if (hasLayout) {
        const rows: (typeof entries)[] = []
        for (const entry of entries) {
          const existing = rows.find((row) => Math.abs(row[0].top - entry.top) <= 6)
          if (existing) existing.push(entry)
          else rows.push([entry])
        }
        rows.sort((a, b) => a[0].top - b[0].top)
        const rowIndex = rows.findIndex((row) =>
          row.some((entry) => entry.option.value === option.value)
        )
        const currentEntry = entries[currentEnabledIndex]
        if (rowIndex >= 0 && rows.length > 1) {
          const targetRow = rows[(rowIndex + dir + rows.length) % rows.length]
          let closest = targetRow[0]
          let bestDist = Math.abs(closest.centerX - currentEntry.centerX)
          for (let i = 1; i < targetRow.length; i++) {
            const dist = Math.abs(targetRow[i].centerX - currentEntry.centerX)
            if (dist < bestDist) {
              bestDist = dist
              closest = targetRow[i]
            }
          }
          nextOption = closest.option
        } else {
          nextOption =
            enabledOptions[(currentEnabledIndex + dir + enabledOptions.length) % enabledOptions.length]
        }
      } else {
        const rowCount = Math.max(1, Math.ceil(options.length / cols))
        const curIdx = options.indexOf(option)
        const curRow = Math.floor(curIdx / cols)
        const curCol = curIdx % cols
        for (let step = 1; step <= rowCount; step++) {
          const targetRow = (curRow + dir * step + rowCount) % rowCount
          const rowStart = targetRow * cols
          const rowEnd = Math.min(options.length, rowStart + cols)
          let best: SwatchOption | undefined
          let bestDist = Infinity
          for (let i = rowStart; i < rowEnd; i++) {
            const candidate = options[i]
            if (candidate.disabled) continue
            const dist = Math.abs((i - rowStart) - curCol)
            if (dist < bestDist) {
              bestDist = dist
              best = candidate
            }
          }
          if (best) {
            nextOption = best
            break
          }
        }
      }
    }

    if (!nextOption) return
    flushSync(() => {
      selectSwatch(nextOption)
    })
    buttonRefs.current.get(nextOption.value)?.focus()
  }

  const activeDetail =
    activeOption?.detail ??
    (activeOption &&
    activeOption.color &&
    activeOption.color !== activeOption.label &&
    !/gradient\(/i.test(activeOption.color)
      ? activeOption.color
      : undefined)

  return (
    <div
      className="iris ir-swatch-picker"
      data-size={size}
      data-disabled={disabled || undefined}
    >
      {name && <input type="hidden" name={name} value={current ?? ''} disabled={disabled} />}
      <div className="ir-row ir-swatch-picker-head">
        <span id={labelId} className="ir-swatch-picker-label">
          {label}
        </span>
        {activeOption && (
          <span
            key={readoutState.changes}
            className={
              readoutState.changes > 0
                ? 'ir-swatch-picker-readout ir-change'
                : 'ir-swatch-picker-readout'
            }
          >
            <span className="ir-swatch-picker-name">{activeOption.label}</span>
            {activeDetail && <span className="ir-value">{activeDetail}</span>}
          </span>
        )}
      </div>

      <div
        className="ir-swatch-picker-grid"
        role="radiogroup"
        aria-labelledby={labelId}
        aria-disabled={disabled || undefined}
        data-dense-cols={cols > 6 || undefined}
        data-wide-cols={cols > 4 || undefined}
        data-mid-cols={cols > 3 || undefined}
        style={{ '--ir-swatch-cols': cols } as CSSProperties}
      >
        {parsedOptions.map(({ option, clear, contrast, fill, tooltip }) => {
          const selected = option.value === current
          const itemDisabled = disabled || Boolean(option.disabled)

          return (
            <button
              key={option.value}
              ref={(node) => {
                if (node) buttonRefs.current.set(option.value, node)
                else buttonRefs.current.delete(option.value)
              }}
              type="button"
              role="radio"
              {...pressFeedback}
              className="ir-swatch-picker-swatch"
              disabled={itemDisabled}
              tabIndex={!itemDisabled && option.value === focusValue ? 0 : -1}
              aria-checked={selected}
              aria-label={option.label}
              title={tooltip}
              onClick={() => selectSwatch(option)}
              onKeyDown={(event) => moveInGrid(event, option)}
            >
              <span
                className="ir-swatch-picker-fill"
                data-clear={clear || undefined}
                style={{ '--ir-fill': fill } as CSSProperties}
              >
                {selected && (
                  <span
                    ref={(node) => {
                      if (node) checkRefs.current.set(option.value, node)
                      else checkRefs.current.delete(option.value)
                    }}
                    className="ir-swatch-picker-check"
                    data-contrast={contrast}
                    aria-hidden="true"
                  >
                    <Check size={size === 'small' ? 12 : 14} strokeWidth={2.4} />
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
