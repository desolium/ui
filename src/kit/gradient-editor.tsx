import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from 'react'
import { flushSync } from 'react-dom'
import * as Popover from 'radix-ui/popover'
import Plus from 'lucide-react/icons/plus'
import Trash2 from 'lucide-react/icons/trash-2'
import { ActionKey, clamp, flatColor, holdSelection, seeThrough, useValue, type ValueProps } from './shared'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { ColorPicker } from './color-picker'

export interface GradientStop {
  id: string
  color: string
  position: number
}

export interface GradientValue {
  stops: GradientStop[]
  angle: number
}

export interface GradientEditorProps extends ValueProps<GradientValue> {
  label: string
  max?: number
  disabled?: boolean
}

const MIN_STOPS = 2
const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

const DEFAULT_GRADIENT: GradientValue = {
  stops: [
    { id: 'stop-1', color: '#5b8def', position: 0 },
    { id: 'stop-2', color: '#a855f7', position: 100 },
  ],
  angle: 90,
}

interface Rgba {
  r: number
  g: number
  b: number
  a: number
  hasAlpha: boolean
}

function parseColor(raw: string): Rgba {
  const match = HEX_PATTERN.exec(raw.trim())
  if (!match) return { r: 128, g: 128, b: 128, a: 1, hasAlpha: false }
  const hex = match[1]
  if (hex.length === 3 || hex.length === 4) {
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
      a: hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1,
      hasAlpha: hex.length === 4,
    }
  }
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
    a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
    hasAlpha: hex.length === 8,
  }
}

function hexByte(value: number) {
  return Math.round(clamp(value, 0, 255))
    .toString(16)
    .padStart(2, '0')
}

function interpolateColor(sorted: readonly GradientStop[], position: number): string {
  if (!sorted.length) return '#808080'
  if (position <= sorted[0].position) return sorted[0].color
  const last = sorted[sorted.length - 1]
  if (position >= last.position) return last.color
  for (let i = 0; i < sorted.length - 1; i++) {
    const left = sorted[i]
    const right = sorted[i + 1]
    if (position >= left.position && position <= right.position) {
      const span = right.position - left.position
      if (span <= 0) return left.color
      const t = (position - left.position) / span
      const a = parseColor(left.color)
      const b = parseColor(right.color)
      const base =
        '#' +
        hexByte(a.r + (b.r - a.r) * t) +
        hexByte(a.g + (b.g - a.g) * t) +
        hexByte(a.b + (b.b - a.b) * t)
      const alpha = a.a + (b.a - a.a) * t
      return a.hasAlpha || b.hasAlpha ? base + hexByte(alpha * 255) : base
    }
  }
  return last.color
}

function gradientCss(angle: number, sorted: readonly GradientStop[]) {
  if (!sorted.length) return 'transparent'
  const list = sorted.map((s) => `${s.color} ${clamp(s.position, 0, 100)}%`).join(', ')
  return `linear-gradient(${angle}deg, ${list})`
}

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

function normalizeGradient(raw: GradientValue): GradientValue {
  const stops = (raw.stops.length >= MIN_STOPS ? raw.stops : DEFAULT_GRADIENT.stops).map((s) => ({
    ...s,
    position: Math.round(clamp(Number.isFinite(s.position) ? s.position : 0, 0, 100)),
  }))
  const angle = Math.round(clamp(Number.isFinite(raw.angle) ? raw.angle : 90, 0, 360))
  return { stops, angle }
}

interface ActiveStopDrag {
  id: string
  pointerId: number
  left: number
  width: number
  pendingX: number | null
  raf: number
}

function positionInBar(left: number, width: number, clientX: number) {
  if (width <= 0) return 0
  return Math.round(clamp((clientX - left) / width) * 100)
}

export function GradientEditor({ label, max = 6, disabled, ...props }: GradientEditorProps) {
  const [raw, set] = useValue<GradientValue>(props, DEFAULT_GRADIENT)
  const { gradient, sorted, rankById, clear, previewFill, barFill } = useMemo(() => {
    const normalized = normalizeGradient(raw)
    const ordered = [...normalized.stops].sort((a, b) => a.position - b.position)
    const ranks = new Map<string, number>()
    for (let i = 0; i < ordered.length; i++) ranks.set(ordered[i].id, i + 1)
    return {
      gradient: normalized,
      sorted: ordered,
      rankById: ranks,
      clear: ordered.some((stop) => seeThrough(stop.color)) || undefined,
      previewFill: gradientCss(normalized.angle, ordered),
      barFill: gradientCss(90, ordered),
    }
  }, [raw])
  const maxStops = Math.max(MIN_STOPS, Number.isFinite(max) ? Math.floor(max) : 6)

  const [selectedId, setSelectedId] = useState<string>(() => gradient.stops[0]?.id ?? '')
  const [colorOpen, setColorOpen] = useState(false)
  const [posDraft, setPosDraft] = useState<string | null>(null)
  const [angleDraft, setAngleDraft] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const barRef = useRef<HTMLDivElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const removeBtnRef = useRef<HTMLButtonElement>(null)
  const stopRefs = useRef(new Map<string, HTMLButtonElement>())
  const dragRef = useRef<ActiveStopDrag | null>(null)
  const barDragRef = useRef<ActiveStopDrag | null>(null)
  const nextIdRef = useRef(0)

  const latestRef = useRef(gradient)
  latestRef.current = gradient

  function cancelDragRaf(drag: ActiveStopDrag | null) {
    if (drag?.raf) {
      cancelAnimationFrame(drag.raf)
      drag.raf = 0
    }
  }

  useEffect(() => {
    return () => {
      cancelDragRaf(dragRef.current)
      cancelDragRaf(barDragRef.current)
    }
  }, [])

  useEffect(() => {
    if (!disabled) return
    setColorOpen(false)
    setPosDraft(null)
    setAngleDraft(null)
    cancelDragRaf(dragRef.current)
    cancelDragRaf(barDragRef.current)
    dragRef.current = null
    barDragRef.current = null
    if (barRef.current) {
      delete barRef.current.dataset.dragging
      barRef.current.querySelectorAll<HTMLElement>('[data-dragging]').forEach((el) => {
        delete el.dataset.dragging
      })
    }
  }, [disabled])

  const selectedStop =
    gradient.stops.find((s) => s.id === selectedId) ?? sorted[0] ?? gradient.stops[0]
  const activeId = selectedStop?.id ?? ''

  function emit(next: GradientValue) {
    latestRef.current = next
    set(next)
  }

  function nextStopId(stops: readonly GradientStop[]) {
    let id = ''
    do {
      nextIdRef.current += 1
      id = 'stop-' + nextIdRef.current
    } while (stops.some((s) => s.id === id))
    return id
  }

  function moveStop(id: string, position: number) {
    if (disabled) return
    const nextPos = Math.round(clamp(position, 0, 100))
    const current = latestRef.current
    const existing = current.stops.find((s) => s.id === id)
    if (!existing || existing.position === nextPos) return
    emit({
      ...current,
      stops: current.stops.map((s) => (s.id === id ? { ...s, position: nextPos } : s)),
    })
  }

  const moveStopRef = useRef(moveStop)
  moveStopRef.current = moveStop

  function scheduleDragMove(ref: { current: ActiveStopDrag | null }, clientX: number) {
    const active = ref.current
    if (!active) return
    active.pendingX = clientX
    if (!active.raf) {
      active.raf = requestAnimationFrame(() => {
        const current = ref.current
        if (!current) return
        current.raf = 0
        const x = current.pendingX
        current.pendingX = null
        if (x !== null) moveStopRef.current(current.id, positionInBar(current.left, current.width, x))
      })
    }
  }

  function updateColor(color: string) {
    if (disabled || !activeId) return
    const current = latestRef.current
    emit({
      ...current,
      stops: current.stops.map((s) => (s.id === activeId ? { ...s, color } : s)),
    })
  }

  function updateAngle(angle: number) {
    if (disabled) return
    const nextAngle = Math.round(clamp(angle, 0, 360))
    const current = latestRef.current
    if (current.angle === nextAngle) return
    emit({ ...current, angle: nextAngle })
  }

  function refuseStopLimit(message: string) {
    respond(barRef.current, 'refuse')
    respond(countRef.current, 'pop')
    setNotice(message)
  }

  function addStopAt(position: number, focusAfter: boolean) {
    const current = latestRef.current
    if (disabled) return null
    if (current.stops.length >= maxStops) {
      refuseStopLimit(`Maximum ${maxStops} stops reached`)
      return null
    }
    const pos = Math.round(clamp(position, 0, 100))
    const ordered = [...current.stops].sort((a, b) => a.position - b.position)
    const id = nextStopId(current.stops)
    const color = interpolateColor(ordered, pos)
    const next: GradientValue = {
      ...current,
      stops: [...current.stops, { id, color, position: pos }],
    }
    setNotice('')
    if (focusAfter) {
      flushSync(() => {
        setSelectedId(id)
        setPosDraft(null)
        emit(next)
      })
      stopRefs.current.get(id)?.focus()
    } else {
      setSelectedId(id)
      setPosDraft(null)
      emit(next)
    }
    return id
  }

  function addStopAtGap() {
    const ordered = [...latestRef.current.stops].sort((a, b) => a.position - b.position)
    let bestPos = 50
    let widest = -1
    for (let i = 0; i < ordered.length - 1; i++) {
      const gap = ordered[i + 1].position - ordered[i].position
      if (gap > widest) {
        widest = gap
        bestPos = Math.round((ordered[i].position + ordered[i + 1].position) / 2)
      }
    }
    addStopAt(bestPos, true)
  }

  function removeStop(id: string, focusFallback: boolean) {
    const current = latestRef.current
    if (disabled) return
    if (current.stops.length <= MIN_STOPS) {
      refuseStopLimit(`Minimum ${MIN_STOPS} stops required`)
      return
    }
    const ordered = [...current.stops].sort((a, b) => a.position - b.position)
    const index = ordered.findIndex((s) => s.id === id)
    if (index < 0) return
    const fallback = ordered[index + 1] ?? ordered[index - 1]
    const next: GradientValue = {
      ...current,
      stops: current.stops.filter((s) => s.id !== id),
    }
    const willDisableRemove = next.stops.length <= MIN_STOPS
    const removeHadKeyboardFocus =
      !focusFallback &&
      willDisableRemove &&
      removeBtnRef.current !== null &&
      document.activeElement === removeBtnRef.current &&
      !removeBtnRef.current.hasAttribute('data-ir-pointer')
    setNotice('')
    if ((focusFallback && fallback) || removeHadKeyboardFocus) {
      flushSync(() => {
        if (fallback) setSelectedId(fallback.id)
        setPosDraft(null)
        emit(next)
      })
      if (focusFallback && fallback) stopRefs.current.get(fallback.id)?.focus()
      else addBtnRef.current?.focus()
    } else {
      if (fallback) setSelectedId(fallback.id)
      setPosDraft(null)
      emit(next)
    }
  }

  function handleBarPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    if (latestRef.current.stops.length >= maxStops) {
      refuseStopLimit(`Maximum ${maxStops} stops reached`)
      return
    }
    const box = barRef.current?.getBoundingClientRect()
    if (!box || box.width <= 0) return
    const pos = positionInBar(box.left, box.width, e.clientX)
    const id = addStopAt(pos, false)
    if (!id) return
    barDragRef.current = {
      id,
      pointerId: e.pointerId,
      left: box.left,
      width: box.width,
      pendingX: null,
      raf: 0,
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic pointer events cannot be captured.
    }
    holdSelection(e.currentTarget)
    e.currentTarget.dataset.dragging = 'true'
  }

  function handleBarPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const active = barDragRef.current
    if (disabled || !active || !e.isPrimary || e.pointerId !== active.pointerId) return
    scheduleDragMove(barDragRef, e.clientX)
  }

  function finishBarDrag(e: ReactPointerEvent<HTMLDivElement>, flush: boolean) {
    const active = barDragRef.current
    if (!active || e.pointerId !== active.pointerId) return
    cancelDragRaf(active)
    const pendingX = flush ? active.pendingX : null
    barDragRef.current = null
    delete e.currentTarget.dataset.dragging
    if (pendingX !== null) moveStop(active.id, positionInBar(active.left, active.width, pendingX))
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    const btn = stopRefs.current.get(active.id)
    if (btn) {
      fromPointer(btn)
      btn.focus({ preventScroll: true })
    }
  }

  function handleStopKeyDown(stop: GradientStop, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    const step = e.shiftKey ? 10 : 1
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      moveStop(stop.id, stop.position - step)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      moveStop(stop.id, stop.position + step)
    } else if (e.key === 'Home') {
      e.preventDefault()
      moveStop(stop.id, 0)
    } else if (e.key === 'End') {
      e.preventDefault()
      moveStop(stop.id, 100)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      if (!e.repeat) removeStop(stop.id, true)
    }
  }

  function commitPosDraft() {
    if (posDraft === null) return
    const parsed = Number(posDraft.trim())
    setPosDraft(null)
    if (Number.isFinite(parsed) && posDraft.trim() !== '') {
      moveStop(activeId, parsed)
    }
  }

  function commitAngleDraft() {
    if (angleDraft === null) return
    const parsed = Number(angleDraft.trim())
    setAngleDraft(null)
    if (Number.isFinite(parsed) && angleDraft.trim() !== '') {
      updateAngle(parsed)
    }
  }

  const canAdd = !disabled && gradient.stops.length < maxStops
  const canRemove = !disabled && gradient.stops.length > MIN_STOPS
  const stopHasAlpha = parseColor(selectedStop.color).hasAlpha

  return (
    <div
      className="iris ir-gradient-editor"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <div className="ir-row">
        <span className="ir-gradient-editor-label">{label}</span>
        <span
          ref={countRef}
          className="ir-value"
          data-limit={
            gradient.stops.length <= MIN_STOPS || gradient.stops.length >= maxStops ? 'true' : undefined
          }
        >
          {gradient.angle}° · {gradient.stops.length} stops
        </span>
      </div>
      <span className="ir-sr" role="status">
        {notice}
      </span>

      <div
        className="ir-gradient-editor-preview"
        data-clear={clear}
        style={{ '--ir-fill': previewFill } as CSSProperties}
        aria-hidden
      />

      <div
        ref={barRef}
        className="ir-gradient-editor-bar"
        data-addable={canAdd || undefined}
        onPointerDown={handleBarPointerDown}
        onPointerMove={handleBarPointerMove}
        onPointerUp={(e) => finishBarDrag(e, true)}
        onPointerCancel={(e) => finishBarDrag(e, false)}
        onLostPointerCapture={(e) => {
          cancelDragRaf(barDragRef.current)
          barDragRef.current = null
          delete e.currentTarget.dataset.dragging
        }}
      >
        <span
          className="ir-gradient-editor-fill"
          data-clear={clear}
          style={{ '--ir-fill': barFill } as CSSProperties}
          aria-hidden
        />

        {/* Render in stable array order so dragging a stop past another keeps pointer capture. */}
        {gradient.stops.map((stop) => {
          const isSelected = stop.id === activeId
          const rank = rankById.get(stop.id) ?? 1
          return (
            <button
              key={stop.id}
              ref={(node) => {
                if (node) stopRefs.current.set(stop.id, node)
                else stopRefs.current.delete(stop.id)
              }}
              type="button"
              role="slider"
              className="ir-gradient-editor-stop"
              style={{ '--ir-pos': stop.position } as CSSProperties}
              disabled={disabled}
              data-selected={isSelected || undefined}
              aria-label={`Stop ${rank}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stop.position}
              aria-valuetext={`${stop.position}%, ${stop.color}`}
              onFocus={() => {
                setSelectedId(stop.id)
                setPosDraft(null)
              }}
              onKeyDown={(e) => handleStopKeyDown(stop, e)}
              onPointerDown={(e) => {
                if (disabled || e.button !== 0 || !e.isPrimary) return
                const box = barRef.current?.getBoundingClientRect()
                if (!box || box.width <= 0) return
                e.stopPropagation()
                fromPointer(e.currentTarget)
                e.currentTarget.focus({ preventScroll: true })
                try {
                  e.currentTarget.setPointerCapture(e.pointerId)
                } catch {
                  // Synthetic pointer events cannot be captured.
                }
                holdSelection(e.currentTarget)
                e.currentTarget.dataset.dragging = 'true'
                dragRef.current = {
                  id: stop.id,
                  pointerId: e.pointerId,
                  left: box.left,
                  width: box.width,
                  pendingX: null,
                  raf: 0,
                }
                setSelectedId(stop.id)
                setPosDraft(null)
              }}
              onPointerMove={(e) => {
                const active = dragRef.current
                if (
                  disabled ||
                  !e.isPrimary ||
                  !active ||
                  active.id !== stop.id ||
                  active.pointerId !== e.pointerId
                ) {
                  return
                }
                scheduleDragMove(dragRef, e.clientX)
              }}
              onPointerUp={(e) => {
                const active = dragRef.current
                if (!active || active.id !== stop.id || active.pointerId !== e.pointerId) return
                cancelDragRaf(active)
                const pendingX = active.pendingX
                dragRef.current = null
                delete e.currentTarget.dataset.dragging
                if (pendingX !== null) moveStop(stop.id, positionInBar(active.left, active.width, pendingX))
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
              }}
              onPointerCancel={(e) => {
                const active = dragRef.current
                if (!active || active.id !== stop.id || active.pointerId !== e.pointerId) return
                cancelDragRaf(active)
                dragRef.current = null
                delete e.currentTarget.dataset.dragging
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
              }}
              onLostPointerCapture={(e) => {
                if (dragRef.current?.id === stop.id) {
                  cancelDragRaf(dragRef.current)
                  dragRef.current = null
                }
                delete e.currentTarget.dataset.dragging
              }}
            >
              <span
                className="ir-gradient-editor-pin"
                style={{ backgroundColor: stop.color }}
                aria-hidden
              />
            </button>
          )
        })}
      </div>

      <div className="ir-gradient-editor-controls">
        <Popover.Root
          open={colorOpen && !disabled}
          onOpenChange={(next) => {
            if (disabled && next) return
            setColorOpen(next)
          }}
        >
          <Popover.Trigger asChild>
            <button
              type="button"
              {...pressFeedback}
              className="ir-gradient-editor-swatch"
              disabled={disabled}
              aria-label={'Stop color ' + selectedStop.color}
            >
              <span
                className="ir-gradient-editor-chip"
                data-clear={seeThrough(selectedStop.color) || undefined}
                style={{ '--ir-fill': flatColor(selectedStop.color) } as CSSProperties}
              />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              className="iris ir-float ir-gradient-editor-pop"
              aria-label="Stop color"
              align="start"
              sideOffset={8}
              collisionPadding={16}
              onPointerDownCapture={finishEntry}
              onKeyDownCapture={finishEntry}
              onInputCapture={finishEntry}
              onCloseAutoFocus={preserveNewFocus}
            >
              <ColorPicker
                label="Stop color"
                value={selectedStop.color}
                onValueChange={updateColor}
                alpha={stopHasAlpha}
                disabled={disabled}
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <div className="ir-gradient-editor-num" data-disabled={disabled || undefined}>
          <span className="ir-gradient-editor-tag" aria-hidden>
            Pos
          </span>
          <input
            type="text"
            inputMode="numeric"
            aria-label="Stop position"
            disabled={disabled}
            value={posDraft ?? String(selectedStop.position)}
            onFocus={() => setPosDraft(String(selectedStop.position))}
            onChange={(e) => {
              const rawText = e.target.value
              setPosDraft(rawText)
              if (/^\d+$/.test(rawText.trim())) {
                const n = Number(rawText.trim())
                if (n >= 0 && n <= 100) moveStop(activeId, n)
              }
            }}
            onBlur={commitPosDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitPosDraft()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setPosDraft(null)
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                const delta = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)
                setPosDraft(null)
                moveStop(activeId, selectedStop.position + delta)
              }
            }}
          />
          <span aria-hidden>%</span>
        </div>

        <div className="ir-gradient-editor-num" data-disabled={disabled || undefined}>
          <span className="ir-gradient-editor-tag" aria-hidden>
            Angle
          </span>
          <input
            type="text"
            inputMode="numeric"
            aria-label="Gradient angle"
            disabled={disabled}
            value={angleDraft ?? String(gradient.angle)}
            onFocus={() => setAngleDraft(String(gradient.angle))}
            onChange={(e) => {
              const rawText = e.target.value
              setAngleDraft(rawText)
              if (/^\d+$/.test(rawText.trim())) {
                const n = Number(rawText.trim())
                if (n >= 0 && n <= 360) updateAngle(n)
              }
            }}
            onBlur={commitAngleDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitAngleDraft()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setAngleDraft(null)
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                const delta = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 15 : 1)
                setAngleDraft(null)
                updateAngle(gradient.angle + delta)
              }
            }}
          />
          <span aria-hidden>°</span>
        </div>

        <div className="ir-compact">
          <ActionKey ref={addBtnRef} aria-label="Add stop" disabled={!canAdd} onClick={addStopAtGap}>
            <Plus size={14} aria-hidden />
          </ActionKey>
          <ActionKey
            ref={removeBtnRef}
            aria-label="Remove stop"
            disabled={!canRemove}
            onClick={() => removeStop(activeId, false)}
          >
            <Trash2 size={14} aria-hidden />
          </ActionKey>
        </div>
      </div>
    </div>
  )
}
