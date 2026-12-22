import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react'
import * as P from 'radix-ui/popover'
import Check from 'lucide-react/icons/check'
import ChevronDown from 'lucide-react/icons/chevron-down'
import Maximize2 from 'lucide-react/icons/maximize-2'
import Minus from 'lucide-react/icons/minus'
import Plus from 'lucide-react/icons/plus'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { ActionKey, clamp, useValue, type ControlSize, type ValueProps } from './shared'

const DEFAULT_PRESETS = [25, 50, 75, 100, 150, 200, 400] as const

function finishEntry(event: SyntheticEvent<HTMLDivElement>) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}

function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) {
    event.preventDefault()
  }
}

export interface ZoomControlProps extends ValueProps<number> {
  label?: string
  min?: number
  max?: number
  step?: number
  presets?: readonly number[]
  onFit?: () => void
  fitLabel?: string
  onReset?: () => void
  resetLabel?: string
  size?: ControlSize
  disabled?: boolean
}

export function ZoomControl({
  label = 'Zoom',
  min = 25,
  max = 400,
  step = 25,
  presets = DEFAULT_PRESETS,
  onFit,
  fitLabel = 'Fit to view',
  onReset,
  resetLabel = 'Reset to 100%',
  size = 'medium',
  disabled = false,
  ...props
}: ZoomControlProps) {
  const safeMin = Number.isFinite(min) ? Math.round(min) : 25
  const safeMax = Number.isFinite(max) ? Math.round(max) : 400
  const lo = Math.min(safeMin, safeMax)
  const hi = Math.max(safeMin, safeMax)
  const increment = Number.isFinite(step) && step > 0 ? Math.max(1, Math.round(step)) : 25
  const fallback = Math.round(clamp(100, lo, hi))

  const [raw, set] = useValue(props, fallback)
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState<'min' | 'max' | null>(null)
  const [notice, setNotice] = useState('')

  const stripRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const valueRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<'min' | 'max' | null>(null)
  const limitTimerRef = useRef(0)
  const pendingPopRef = useRef<number | null>(null)
  const pendingPopTimerRef = useRef(0)
  const pointerCloseRef = useRef(false)

  const current = Number.isFinite(raw) ? Math.round(clamp(raw, lo, hi)) : fallback
  const atMin = current <= lo
  const atMax = current >= hi

  const validPresets = useMemo(
    () =>
      Array.from(
        new Set(
          presets
            .filter((entry) => Number.isFinite(entry))
            .map((entry) => Math.round(entry))
            .filter((entry) => entry >= lo && entry <= hi)
        )
      ).sort((a, b) => a - b),
    [presets, lo, hi]
  )

  const hasMenuItems = validPresets.length > 0 || Boolean(onFit) || Boolean(onReset)

  function clearLimit() {
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = 0
    wallRef.current = null
    setLimit(null)
    setNotice('')
  }

  function hitLimit(side: 'min' | 'max') {
    const rtl = stripRef.current?.matches(':dir(rtl)') ?? false
    const direction = ((side === 'max' ? 1 : -1) * (rtl ? -1 : 1)) as 1 | -1
    respond(stripRef.current, 'edgeX', direction)
    setLimit(side)
    setNotice(side === 'min' ? `Minimum ${lo}% reached` : `Maximum ${hi}% reached`)
    window.clearTimeout(limitTimerRef.current)
    limitTimerRef.current = window.setTimeout(() => {
      setLimit(null)
      setNotice('')
    }, 1200)
  }

  useEffect(() => {
    if (disabled && open) setOpen(false)
  }, [disabled, open])

  useEffect(() => {
    if (disabled || (current > lo && current < hi)) {
      clearLimit()
    }
  }, [disabled, current, lo, hi])

  useEffect(() => {
    if (pendingPopRef.current !== null && pendingPopRef.current === current) {
      pendingPopRef.current = null
      window.clearTimeout(pendingPopTimerRef.current)
      respond(valueRef.current, 'pop')
    }
  }, [current])

  useEffect(
    () => () => {
      window.clearTimeout(limitTimerRef.current)
      window.clearTimeout(pendingPopTimerRef.current)
    },
    []
  )

  function applyZoom(nextValue: number, pop = false) {
    if (disabled) return
    const clamped = Math.round(clamp(nextValue, lo, hi))
    if (clamped !== current) {
      if (pop) {
        pendingPopRef.current = clamped
        window.clearTimeout(pendingPopTimerRef.current)
        pendingPopTimerRef.current = window.setTimeout(() => {
          pendingPopRef.current = null
        }, 0)
      }
      set(clamped)
    }
    clearLimit()
  }

  function stepBy(delta: number) {
    if (disabled) return
    const rawNext = current + delta
    const snapped = Math.round(clamp(rawNext, lo, hi))
    if (snapped !== current) set(snapped)

    const hit: 'min' | 'max' | null =
      delta < 0 && (rawNext < lo || (atMin && snapped === lo))
        ? 'min'
        : delta > 0 && (rawNext > hi || (atMax && snapped === hi))
          ? 'max'
          : null

    if (hit) {
      if (wallRef.current !== hit) {
        wallRef.current = hit
        hitLimit(hit)
      }
    } else {
      clearLimit()
    }
  }

  function jumpTo(side: 'min' | 'max') {
    if (disabled) return
    const target = side === 'min' ? lo : hi
    if (current === target) {
      if (wallRef.current !== side) {
        wallRef.current = side
        hitLimit(side)
      }
      return
    }
    set(target)
    clearLimit()
  }

  function handleStripKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled || open || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      stepBy(increment)
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault()
      stepBy(-increment)
    } else if (event.key === '0') {
      event.preventDefault()
      clearLimit()
      if (onReset) onReset()
      else applyZoom(fallback, true)
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || open || event.altKey || event.ctrlKey || event.metaKey) return
    const rtl = event.currentTarget.matches(':dir(rtl)')
    if (event.key === 'ArrowUp' || (event.key === 'ArrowRight' && !rtl) || (event.key === 'ArrowLeft' && rtl)) {
      event.preventDefault()
      stepBy(event.shiftKey ? increment * 2 : increment)
    } else if (
      event.key === 'ArrowDown' ||
      (event.key === 'ArrowLeft' && !rtl) ||
      (event.key === 'ArrowRight' && rtl)
    ) {
      event.preventDefault()
      stepBy(event.shiftKey ? -increment * 2 : -increment)
    } else if (event.key === 'Home') {
      event.preventDefault()
      jumpTo('min')
    } else if (event.key === 'End') {
      event.preventDefault()
      jumpTo('max')
    }
  }

  function handlePanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const buttons = panelRef.current
      ? Array.from(panelRef.current.querySelectorAll<HTMLButtonElement>('button:enabled'))
      : []
    if (buttons.length === 0) return
    const index = buttons.findIndex((btn) => btn === event.target)
    event.preventDefault()
    const next =
      event.key === 'Home'
        ? buttons[0]
        : event.key === 'End'
          ? buttons[buttons.length - 1]
          : index < 0
            ? buttons[0]
            : buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]
    next.focus()
  }

  const iconSize = size === 'small' ? 14 : 15

  return (
    <div
      ref={stripRef}
      className="iris ir-zoom-control"
      role="group"
      aria-label={label}
      data-size={size}
      data-limit={limit ?? undefined}
      data-disabled={disabled || undefined}
      onKeyDown={handleStripKeyDown}
    >
      <ActionKey
        className="ir-zoom-control-step"
        disabled={disabled}
        aria-disabled={(!disabled && atMin) || undefined}
        aria-label="Zoom out"
        onClick={() => stepBy(-increment)}
      >
        <Minus size={iconSize} aria-hidden="true" />
      </ActionKey>

      {hasMenuItems ? (
        <P.Root
          open={open}
          onOpenChange={(next) => {
            if (disabled && next) return
            setOpen(next)
          }}
        >
          <P.Trigger asChild>
            <button
              ref={triggerRef}
              type="button"
              {...pressFeedback}
              className="ir-zoom-control-trigger"
              disabled={disabled}
              aria-label={`${label} ${current}%, choose zoom level`}
              onKeyDown={handleTriggerKeyDown}
            >
              <span className="ir-contact">
                <span ref={valueRef} className="ir-value ir-zoom-control-value">
                  {current}%
                </span>
                <ChevronDown size={13} className="ir-zoom-control-chevron" aria-hidden="true" />
              </span>
            </button>
          </P.Trigger>
          <P.Portal>
            <P.Content
              ref={panelRef}
              className="iris ir-float ir-zoom-control-panel"
              aria-label={`${label} presets`}
              align="center"
              sideOffset={8}
              collisionPadding={16}
              onPointerDownCapture={finishEntry}
              onKeyDownCapture={finishEntry}
              onInputCapture={finishEntry}
              onKeyDown={handlePanelKeyDown}
              onOpenAutoFocus={(event) => {
                event.preventDefault()
                const active =
                  panelRef.current?.querySelector<HTMLButtonElement>(
                    'button[aria-pressed="true"]:enabled'
                  ) ?? panelRef.current?.querySelector<HTMLButtonElement>('button:enabled')
                active?.focus()
              }}
              onCloseAutoFocus={(event) => {
                preserveNewFocus(event)
                if (pointerCloseRef.current) {
                  pointerCloseRef.current = false
                  if (!event.defaultPrevented && triggerRef.current) {
                    fromPointer(triggerRef.current)
                  }
                }
              }}
            >
              {validPresets.length > 0 && (
                <div className="ir-zoom-control-list" role="group" aria-label="Zoom presets">
                  {validPresets.map((preset) => {
                    const selected = preset === current
                    return (
                      <button
                        key={preset}
                        type="button"
                        {...pressFeedback}
                        className="ir-option ir-zoom-control-option"
                        aria-pressed={selected}
                        data-active={selected || undefined}
                        onClick={(event) => {
                          pointerCloseRef.current = event.detail !== 0
                          applyZoom(preset, true)
                          setOpen(false)
                        }}
                      >
                        <span className="ir-zoom-control-preset">{preset}%</span>
                        {selected && (
                          <Check size={14} className="ir-zoom-control-check" aria-hidden="true" />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}

              {validPresets.length > 0 && (onFit || onReset) && (
                <div className="ir-menu-divider" role="separator" />
              )}

              {(onFit || onReset) && (
                <div className="ir-zoom-control-actions">
                  {onFit && (
                    <button
                      type="button"
                      {...pressFeedback}
                      className="ir-option ir-zoom-control-option ir-zoom-control-action"
                      onClick={(event) => {
                        pointerCloseRef.current = event.detail !== 0
                        setOpen(false)
                        clearLimit()
                        onFit()
                      }}
                    >
                      <span className="ir-option-icon" aria-hidden="true">
                        <Maximize2 size={14} />
                      </span>
                      <span className="ir-option-name">{fitLabel}</span>
                    </button>
                  )}
                  {onReset && (
                    <button
                      type="button"
                      {...pressFeedback}
                      className="ir-option ir-zoom-control-option ir-zoom-control-action"
                      onClick={(event) => {
                        pointerCloseRef.current = event.detail !== 0
                        setOpen(false)
                        clearLimit()
                        onReset()
                      }}
                    >
                      <span className="ir-option-icon" aria-hidden="true">
                        <RotateCcw size={14} />
                      </span>
                      <span className="ir-option-name">{resetLabel}</span>
                    </button>
                  )}
                </div>
              )}
            </P.Content>
          </P.Portal>
        </P.Root>
      ) : (
        <span ref={valueRef} className="ir-value ir-zoom-control-readout">
          {current}%
        </span>
      )}

      <ActionKey
        className="ir-zoom-control-step"
        disabled={disabled}
        aria-disabled={(!disabled && atMax) || undefined}
        aria-label="Zoom in"
        onClick={() => stepBy(increment)}
      >
        <Plus size={iconSize} aria-hidden="true" />
      </ActionKey>

      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {notice}
      </span>
    </div>
  )
}
