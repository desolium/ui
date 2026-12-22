import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import Trash2 from 'lucide-react/icons/trash-2'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'

export interface CurvePoint {
  x: number
  y: number
}

export interface CurvePreset {
  id: string
  label: string
  points: readonly CurvePoint[]
}

export interface CurveEditorProps extends ValueProps<CurvePoint[]> {
  label: string
  /** Keep the first point pinned to x = 0 and the last pinned to x = 1. Defaults to true. */
  lockEndpoints?: boolean
  /** Maximum number of control points allowed. Defaults to 12. */
  maxPoints?: number
  /** Show built-in quick presets (`Linear`, `S-Curve`, `Lift`, `Matte`) or pass custom presets. */
  presets?: boolean | readonly CurvePreset[]
  disabled?: boolean
}

const MIN_DX = 0.02
const MAX_FITTING_POINTS = Math.floor(1 / MIN_DX) + 1
const VIEW_W = 240
const VIEW_H = 160

const DEFAULT_POINTS: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 1, y: 1 },
]

const BUILTIN_PRESETS: readonly CurvePreset[] = [
  {
    id: 'linear',
    label: 'Linear',
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
  },
  {
    id: 's-curve',
    label: 'S-Curve',
    points: [
      { x: 0, y: 0 },
      { x: 0.25, y: 0.16 },
      { x: 0.75, y: 0.84 },
      { x: 1, y: 1 },
    ],
  },
  {
    id: 'lift',
    label: 'Lift',
    points: [
      { x: 0, y: 0.12 },
      { x: 0.5, y: 0.58 },
      { x: 1, y: 1 },
    ],
  },
  {
    id: 'matte',
    label: 'Matte',
    points: [
      { x: 0, y: 0.14 },
      { x: 0.25, y: 0.28 },
      { x: 0.78, y: 0.82 },
      { x: 1, y: 0.9 },
    ],
  },
]

const round3 = (n: number) => Math.round(n * 1000) / 1000
const round2 = (n: number) => Math.round(n * 100) / 100
const pct = (n: number) => (n * 100).toFixed(3) + '%'

function normalizePoints(raw: readonly CurvePoint[] | undefined, lockEndpoints: boolean): CurvePoint[] {
  const source = Array.isArray(raw) && raw.length >= 2 ? raw : DEFAULT_POINTS
  const sorted = source
    .map((p) => ({
      x: round3(clamp(Number.isFinite(p?.x) ? p.x : 0, 0, 1)),
      y: round3(clamp(Number.isFinite(p?.y) ? p.y : 0, 0, 1)),
    }))
    .sort((a, b) => a.x - b.x)

  let capped = sorted
  if (sorted.length > MAX_FITTING_POINTS) {
    const interiorMax = MAX_FITTING_POINTS - 2
    capped = [sorted[0]]
    for (let i = 1; i <= interiorMax; i++) {
      const idx = Math.min(sorted.length - 2, Math.round((i * (sorted.length - 2)) / interiorMax))
      capped.push(sorted[idx])
    }
    capped.push(sorted[sorted.length - 1])
  }

  const out = capped.map((p) => ({ ...p }))
  const m = out.length
  if (m < 2) return DEFAULT_POINTS.map((p) => ({ ...p }))

  if (lockEndpoints) {
    out[0].x = 0
    out[m - 1].x = 1
  }

  // Forward pass guarantees minimum spacing MIN_DX between consecutive points.
  for (let i = 1; i < m; i++) {
    const minX = round3(out[i - 1].x + MIN_DX)
    if (out[i].x < minX) out[i].x = minX
  }

  // Backward pass pulls points back inside [0, 1] so interior crowding never drops the right endpoint.
  if (out[m - 1].x > 1) out[m - 1].x = 1
  for (let i = m - 2; i >= 0; i--) {
    const maxX = round3(out[i + 1].x - MIN_DX)
    if (out[i].x > maxX) out[i].x = maxX
  }

  if (lockEndpoints) {
    out[0].x = 0
    out[m - 1].x = 1
  } else {
    out[0].x = round3(clamp(out[0].x, 0, Math.max(0, out[1].x - MIN_DX)))
  }
  return out
}

/** Fritsch–Carlson monotone cubic Hermite spline converted to exact SVG cubic Bézier commands. */
function buildSplinePaths(points: readonly CurvePoint[]): { stroke: string; fill: string } {
  const n = points.length
  if (n < 2) return { stroke: '', fill: '' }

  const h: number[] = []
  const delta: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-6, points[i + 1].x - points[i].x)
    h.push(dx)
    delta.push((points[i + 1].y - points[i].y) / dx)
  }

  const m: number[] = new Array(n).fill(0)
  m[0] = delta[0]
  m[n - 1] = delta[n - 2]

  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0
    } else {
      const w1 = 2 * h[i] + h[i - 1]
      const w2 = h[i] + 2 * h[i - 1]
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i])
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(delta[i]) < 1e-9) {
      m[i] = 0
      m[i + 1] = 0
    } else {
      const alpha = m[i] / delta[i]
      const beta = m[i + 1] / delta[i]
      if (alpha < 0) m[i] = 0
      if (beta < 0) m[i + 1] = 0
      const r2 = alpha * alpha + beta * beta
      if (r2 > 9) {
        const tau = 3 / Math.sqrt(r2)
        m[i] = tau * alpha * delta[i]
        m[i + 1] = tau * beta * delta[i]
      }
    }
  }

  const sx = (x: number) => Number((x * VIEW_W).toFixed(2))
  const sy = (y: number) => Number(((1 - y) * VIEW_H).toFixed(2))

  const first = points[0]
  const last = points[n - 1]
  let stroke =
    first.x > 0
      ? `M0 ${sy(first.y)} L${sx(first.x)} ${sy(first.y)}`
      : `M${sx(first.x)} ${sy(first.y)}`

  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const step = h[i] / 3
    const c1x = p0.x + step
    const c1y = clamp(p0.y + m[i] * step, 0, 1)
    const c2x = p1.x - step
    const c2y = clamp(p1.y - m[i + 1] * step, 0, 1)
    stroke += ` C${sx(c1x)} ${sy(c1y)} ${sx(c2x)} ${sy(c2y)} ${sx(p1.x)} ${sy(p1.y)}`
  }

  if (last.x < 1) {
    stroke += ` L${VIEW_W} ${sy(last.y)}`
  }

  const fill = `${stroke} L${VIEW_W} ${VIEW_H} L0 ${VIEW_H} Z`
  return { stroke, fill }
}

function sameCurve(a: readonly CurvePoint[], b: readonly CurvePoint[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i].x - b[i].x) > 0.005 || Math.abs(a[i].y - b[i].y) > 0.005) return false
  }
  return true
}

const CurveGrid = memo(function CurveGrid() {
  return (
    <>
      {[0.25, 0.5, 0.75].map((t) => (
        <g key={t}>
          <line
            x1={t * VIEW_W}
            y1="0"
            x2={t * VIEW_W}
            y2={VIEW_H}
            className="ir-curve-editor-grid"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1={t * VIEW_H}
            x2={VIEW_W}
            y2={t * VIEW_H}
            className="ir-curve-editor-grid"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
      <line
        x1="0"
        y1={VIEW_H}
        x2={VIEW_W}
        y2="0"
        className="ir-curve-editor-diag"
        vectorEffect="non-scaling-stroke"
      />
    </>
  )
})

export function CurveEditor({
  label,
  lockEndpoints = true,
  maxPoints = 12,
  presets = true,
  disabled,
  ...props
}: CurveEditorProps) {
  const [raw, setPoints] = useValue<CurvePoint[]>(props, DEFAULT_POINTS)
  const points = useMemo(() => normalizePoints(raw, lockEndpoints), [raw, lockEndpoints])
  const limit = Number.isFinite(maxPoints)
    ? Math.max(2, Math.floor(maxPoints))
    : maxPoints === Infinity
      ? MAX_FITTING_POINTS
      : 12

  const [selectedIndex, setSelectedIndex] = useState<number>(() => (points.length > 2 ? 1 : 0))
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  const canvasRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const pointRefs = useRef(new Map<number, HTMLButtonElement>())
  const dragIndexRef = useRef<number | null>(null)
  const dragPointerIdRef = useRef<number | null>(null)
  const canvasBoxRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null)
  const pendingPointerRef = useRef<{ clientX: number; clientY: number } | null>(null)
  const rafRef = useRef(0)
  const releaseSelectionRef = useRef<(() => void) | null>(null)
  const latestRef = useRef(points)
  latestRef.current = points
  const gradientId = useId()
  const hintId = useId()

  const activeIndex = clamp(selectedIndex, 0, points.length - 1)
  const activePoint = points[activeIndex]
  const normalizedPresets = useMemo(() => {
    const list: readonly CurvePreset[] =
      presets === false ? [] : presets === true ? BUILTIN_PRESETS : presets
    return list.map((preset) => ({
      preset,
      normalized: normalizePoints(preset.points, lockEndpoints),
    }))
  }, [presets, lockEndpoints])

  function cancelPendingMove() {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    pendingPointerRef.current = null
  }

  function clearDrag() {
    cancelPendingMove()
    dragIndexRef.current = null
    dragPointerIdRef.current = null
    canvasBoxRef.current = null
    releaseSelectionRef.current?.()
    releaseSelectionRef.current = null
    setDraggingIndex(null)
  }

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
      releaseSelectionRef.current?.()
    }
  }, [])

  useEffect(() => {
    if (disabled && dragIndexRef.current !== null) clearDrag()
  }, [disabled])

  function emit(next: CurvePoint[]) {
    if (props.value === undefined) latestRef.current = next
    setPoints(next)
  }

  function measureCanvas() {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (rect && rect.width > 0 && rect.height > 0) {
      const box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      canvasBoxRef.current = box
      return box
    }
    return null
  }

  function pointerToNormalized(clientX: number, clientY: number, useCached: boolean): CurvePoint {
    const box = (useCached ? canvasBoxRef.current : null) ?? measureCanvas()
    if (!box || box.width <= 0 || box.height <= 0) return { x: 0, y: 0 }
    const x = clamp((clientX - box.left) / box.width, 0, 1)
    const y = clamp(1 - (clientY - box.top) / box.height, 0, 1)
    return { x: round3(x), y: round3(y) }
  }

  function movePoint(index: number, rawX: number, rawY: number) {
    if (disabled) return
    const cur = latestRef.current
    if (index < 0 || index >= cur.length) return

    const isFirst = index === 0
    const isLast = index === cur.length - 1
    let x: number
    if (lockEndpoints && isFirst) {
      x = 0
    } else if (lockEndpoints && isLast) {
      x = 1
    } else {
      const minX = isFirst ? 0 : cur[index - 1].x + MIN_DX
      const maxX = isLast ? 1 : cur[index + 1].x - MIN_DX
      x = round3(clamp(rawX, minX, maxX))
    }
    const y = round3(clamp(rawY, 0, 1))
    if (cur[index].x === x && cur[index].y === y) return

    const next = cur.map((pt, i) => (i === index ? { x, y } : pt))
    emit(next)
    setNotice((prev) => (prev ? '' : prev))
  }

  const movePointRef = useRef(movePoint)
  movePointRef.current = movePoint

  function flushPendingMove() {
    rafRef.current = 0
    const idx = dragIndexRef.current
    const pending = pendingPointerRef.current
    pendingPointerRef.current = null
    if (idx === null || !pending) return
    const pos = pointerToNormalized(pending.clientX, pending.clientY, true)
    movePointRef.current(idx, pos.x, pos.y)
  }

  function scheduleMove(clientX: number, clientY: number) {
    pendingPointerRef.current = { clientX, clientY }
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(flushPendingMove)
    }
  }

  function removePoint(index: number, restoreFocus: boolean, viaPointer = false) {
    const cur = latestRef.current
    if (disabled) return
    if (index <= 0 || index >= cur.length - 1 || cur.length <= 2) {
      respond(canvasRef.current, 'refuse')
      setNotice('Endpoints cannot be removed')
      return
    }
    const next = cur.filter((_, i) => i !== index)
    const nextIndex = Math.min(index, next.length - 1)
    const nextStillDeletable = nextIndex > 0 && nextIndex < next.length - 1 && next.length > 2
    const shouldFocusPoint = restoreFocus || !nextStillDeletable
    setNotice('')
    if (shouldFocusPoint) {
      flushSync(() => {
        setSelectedIndex(nextIndex)
        emit(next)
      })
      const target = pointRefs.current.get(nextIndex)
      if (target) {
        if (viaPointer) fromPointer(target)
        target.focus({ preventScroll: true })
      }
    } else {
      setSelectedIndex(nextIndex)
      emit(next)
    }
  }

  function insertAndDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    const box = measureCanvas()
    const pos = pointerToNormalized(e.clientX, e.clientY, true)
    const cur = latestRef.current

    // If pointer lands within 12 px of an existing point, drag it instead of inserting a duplicate.
    let closest = -1
    let closestDist = Infinity
    const w = box?.width ?? VIEW_W
    const h = box?.height ?? VIEW_H
    for (let i = 0; i < cur.length; i++) {
      const d = Math.hypot((cur[i].x - pos.x) * w, (cur[i].y - pos.y) * h)
      if (d < closestDist) {
        closestDist = d
        closest = i
      }
    }
    if (closest >= 0 && closestDist < 12) {
      dragIndexRef.current = closest
      dragPointerIdRef.current = e.pointerId
      setSelectedIndex(closest)
      setDraggingIndex(closest)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic pointer events may not carry an active pointer id.
      }
      releaseSelectionRef.current?.()
      releaseSelectionRef.current = holdSelection(e.currentTarget)
      movePoint(closest, pos.x, pos.y)
      return
    }

    if (cur.length >= limit) {
      respond(canvasRef.current, 'refuse')
      respond(readoutRef.current, 'pop')
      setNotice(`Maximum ${limit} points reached`)
      return
    }

    // Find insertion slot between neighbors with room for MIN_DX.
    let insertAt = cur.findIndex((pt) => pt.x > pos.x)
    if (insertAt < 0) insertAt = cur.length
    if (lockEndpoints) {
      insertAt = clamp(insertAt, 1, cur.length - 1)
    }

    const minX = insertAt > 0 ? cur[insertAt - 1].x + MIN_DX : 0
    const maxX = insertAt < cur.length ? cur[insertAt].x - MIN_DX : 1
    if (minX > maxX) {
      respond(canvasRef.current, 'refuse')
      setNotice('Not enough horizontal room to insert a point here')
      return
    }

    const inserted: CurvePoint = { x: round3(clamp(pos.x, minX, maxX)), y: round3(pos.y) }
    const next = [...cur.slice(0, insertAt), inserted, ...cur.slice(insertAt)]
    setNotice('')
    dragIndexRef.current = insertAt
    dragPointerIdRef.current = e.pointerId
    setSelectedIndex(insertAt)
    setDraggingIndex(insertAt)
    emit(next)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic pointer events may not carry an active pointer id.
    }
    releaseSelectionRef.current?.()
    releaseSelectionRef.current = holdSelection(e.currentTarget)
  }

  function handleCanvasMove(e: ReactPointerEvent<HTMLDivElement>) {
    const idx = dragIndexRef.current
    if (disabled || idx === null || !e.isPrimary || dragPointerIdRef.current !== e.pointerId) return
    scheduleMove(e.clientX, e.clientY)
  }

  function finishCanvasDrag(e: ReactPointerEvent<HTMLDivElement>, commitPending: boolean) {
    const idx = dragIndexRef.current
    if (idx === null) return
    if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) return
    if (commitPending && pendingPointerRef.current) {
      const pending = pendingPointerRef.current
      cancelPendingMove()
      const pos = pointerToNormalized(pending.clientX, pending.clientY, true)
      movePoint(idx, pos.x, pos.y)
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore if capture was already released.
    }
    clearDrag()
    const ptEl = pointRefs.current.get(idx)
    if (ptEl) {
      fromPointer(ptEl)
      ptEl.focus({ preventScroll: true })
    }
  }

  function handlePointKeyDown(index: number, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    const cur = latestRef.current[index]
    if (!cur) return
    const step = e.shiftKey ? 0.1 : 0.01

    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      movePoint(index, cur.x - step, cur.y)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      movePoint(index, cur.x + step, cur.y)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      movePoint(index, cur.x, cur.y + step)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      movePoint(index, cur.x, cur.y - step)
    } else if (e.key === 'Home') {
      e.preventDefault()
      movePoint(index, cur.x, 0)
    } else if (e.key === 'End') {
      e.preventDefault()
      movePoint(index, cur.x, 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      movePoint(index, cur.x, cur.x)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      if (!e.repeat) removePoint(index, true)
    }
  }

  const { stroke, fill } = useMemo(() => buildSplinePaths(points), [points])
  const isLinear = sameCurve(points, DEFAULT_POINTS)
  const canDeleteSelected = !disabled && activeIndex > 0 && activeIndex < points.length - 1 && points.length > 2

  return (
    <div
      className="iris ir-curve-editor"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
      data-dragging={draggingIndex !== null || undefined}
    >
      <div className="ir-curve-editor-head">
        <span className="ir-curve-editor-title ir-cut">{label}</span>
        <span ref={readoutRef} className="ir-value ir-curve-editor-readout">
          {round2(activePoint.x).toFixed(2)} → {round2(activePoint.y).toFixed(2)}
        </span>
      </div>

      <span className="ir-sr" id={hintId}>
        Use arrow keys to nudge the selected point by 0.01, Shift with arrows for 0.10, Home or End for 0 or 1,
        Enter to return to the diagonal, and Delete to remove an interior point.
      </span>

      <div className="ir-curve-editor-stage" data-dragging={draggingIndex !== null || undefined}>
        <div
          ref={canvasRef}
          className="ir-curve-editor-canvas"
          data-dragging={draggingIndex !== null || undefined}
          onPointerDown={insertAndDrag}
          onPointerMove={handleCanvasMove}
          onPointerUp={(e) => finishCanvasDrag(e, true)}
          onPointerCancel={(e) => finishCanvasDrag(e, false)}
          onLostPointerCapture={() => {
            if (dragIndexRef.current !== null) clearDrag()
          }}
        >
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.14" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>

          <CurveGrid />

          {/* Selected point crosshairs */}
          <line
            x1={activePoint.x * VIEW_W}
            y1="0"
            x2={activePoint.x * VIEW_W}
            y2={VIEW_H}
            className="ir-curve-editor-cross"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1={(1 - activePoint.y) * VIEW_H}
            x2={VIEW_W}
            y2={(1 - activePoint.y) * VIEW_H}
            className="ir-curve-editor-cross"
            vectorEffect="non-scaling-stroke"
          />

          {/* Monotone cubic spline fill & stroke */}
          <path d={fill} fill={`url(#${gradientId})`} />
          <path d={stroke} className="ir-curve-editor-path" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>

        {points.map((pt, index) => {
          const isEndpoint = index === 0 || index === points.length - 1
          const isSelected = index === activeIndex
          const isDragging = index === draggingIndex
          const roleName =
            index === 0
              ? 'Black endpoint'
              : index === points.length - 1
                ? 'White endpoint'
                : `Point ${index + 1} of ${points.length}`

          return (
            <button
              key={index}
              ref={(node) => {
                if (node) pointRefs.current.set(index, node)
                else pointRefs.current.delete(index)
              }}
              type="button"
              disabled={disabled}
              className="ir-curve-editor-point"
              style={{ left: pct(pt.x), bottom: pct(pt.y) }}
              data-selected={isSelected || undefined}
              data-endpoint={isEndpoint || undefined}
              data-dragging={isDragging || undefined}
              aria-label={`${roleName}, input ${round2(pt.x).toFixed(2)}, output ${round2(pt.y).toFixed(2)}`}
              aria-describedby={hintId}
              onFocus={() => setSelectedIndex(index)}
              onPointerDown={(e) => {
                if (disabled || e.button !== 0 || !e.isPrimary) return
                e.stopPropagation()
                measureCanvas()
                fromPointer(e.currentTarget)
                e.currentTarget.focus({ preventScroll: true })
                try {
                  e.currentTarget.setPointerCapture(e.pointerId)
                } catch {
                  // Synthetic pointer events may not carry an active pointer id.
                }
                releaseSelectionRef.current?.()
                releaseSelectionRef.current = holdSelection(e.currentTarget)
                dragIndexRef.current = index
                dragPointerIdRef.current = e.pointerId
                setSelectedIndex(index)
                setDraggingIndex(index)
              }}
              onPointerMove={(e) => {
                if (
                  disabled ||
                  !e.isPrimary ||
                  dragIndexRef.current !== index ||
                  dragPointerIdRef.current !== e.pointerId
                ) {
                  return
                }
                scheduleMove(e.clientX, e.clientY)
              }}
              onPointerUp={(e) => {
                if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) return
                if (dragIndexRef.current === index && pendingPointerRef.current) {
                  const pending = pendingPointerRef.current
                  cancelPendingMove()
                  const pos = pointerToNormalized(pending.clientX, pending.clientY, true)
                  movePoint(index, pos.x, pos.y)
                }
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId)
                  }
                } catch {
                  // Ignore if capture was already released.
                }
                if (dragIndexRef.current === index) clearDrag()
              }}
              onPointerCancel={(e) => {
                if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) return
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId)
                  }
                } catch {
                  // Ignore if capture was already released.
                }
                if (dragIndexRef.current === index) clearDrag()
              }}
              onLostPointerCapture={() => {
                if (dragIndexRef.current === index) clearDrag()
              }}
              onDoubleClick={(e) => {
                e.stopPropagation()
                if (!disabled && !isEndpoint) removePoint(index, true, true)
              }}
              onKeyDown={(e) => handlePointKeyDown(index, e)}
            />
          )
        })}
        </div>
      </div>

      <div className="ir-curve-editor-bar">
        {normalizedPresets.length > 0 && (
          <div className="ir-curve-editor-presets" role="group" aria-label="Curve presets">
            {normalizedPresets.map(({ preset, normalized }) => {
              const active = sameCurve(points, normalized)
              return (
                <button
                  key={preset.id}
                  type="button"
                  {...pressFeedback}
                  className="ir-curve-editor-preset"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => {
                    const next = normalized.map((p) => ({ ...p }))
                    emit(next)
                    setSelectedIndex(next.length > 2 ? 1 : 0)
                    setNotice(`Applied ${preset.label} curve`)
                  }}
                >
                  <span className="ir-contact">{preset.label}</span>
                </button>
              )
            })}
          </div>
        )}

        <div className="ir-compact ir-curve-editor-actions">
          <ActionKey
            aria-label="Remove selected point"
            title="Remove point (Delete)"
            disabled={!canDeleteSelected}
            onClick={(e) => removePoint(activeIndex, false, e.detail !== 0)}
          >
            <Trash2 size={13} aria-hidden />
          </ActionKey>
          <ActionKey
            aria-label="Reset curve"
            title="Reset to linear"
            disabled={disabled || isLinear}
            onClick={() => {
              const next = DEFAULT_POINTS.map((p) => ({ ...p }))
              emit(next)
              setSelectedIndex(0)
              setNotice('Curve reset to linear')
            }}
          >
            <RotateCcw size={13} aria-hidden />
          </ActionKey>
        </div>
      </div>

      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {notice}
      </span>
    </div>
  )
}
