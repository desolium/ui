import {
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import Lock from 'lucide-react/icons/lock'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import Unlock from 'lucide-react/icons/unlock'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'
import { fromPointer } from './press'
import { respond } from './respond'

export interface TransformValue {
  x: number
  y: number
  width: number
  height: number
  /** Rotation in degrees (-180..180). */
  rotation: number
}

export interface TransformBoxProps extends ValueProps<TransformValue> {
  label: string
  /** Logical width of the bounded stage. Defaults to 320. */
  stageWidth?: number
  /** Logical height of the bounded stage. Defaults to 200. */
  stageHeight?: number
  /** Minimum width and height in stage units. Defaults to 24. */
  minSize?: number
  /** Initial aspect-ratio lock state. Defaults to false. */
  defaultLocked?: boolean
  /** Optional content displayed inside the transformed box. */
  children?: ReactNode
  disabled?: boolean
}

type Corner = 'nw' | 'ne' | 'sw' | 'se'
type DragMode =
  | { kind: 'move'; startX: number; startY: number; orig: TransformValue }
  | {
      kind: 'resize'
      corner: Corner
      sx: -1 | 1
      sy: -1 | 1
      anchorX: number
      anchorY: number
      origW: number
      origH: number
      rad: number
      rotation: number
    }
  | { kind: 'rotate'; centerX: number; centerY: number }

type FieldKey = keyof TransformValue

const CORNERS: readonly { id: Corner; label: string; sx: -1 | 1; sy: -1 | 1 }[] = [
  { id: 'nw', label: 'Top-left corner resize handle', sx: -1, sy: -1 },
  { id: 'ne', label: 'Top-right corner resize handle', sx: 1, sy: -1 },
  { id: 'sw', label: 'Bottom-left corner resize handle', sx: -1, sy: 1 },
  { id: 'se', label: 'Bottom-right corner resize handle', sx: 1, sy: 1 },
]

function normalizeAngle(deg: number) {
  if (!Number.isFinite(deg)) return 0
  let a = Math.round(deg) % 360
  if (a > 180) a -= 360
  if (a <= -180) a += 360
  return Object.is(a, -0) ? 0 : a
}

function defaultTransform(stageW: number, stageH: number, minSize: number): TransformValue {
  const width = Math.max(minSize, Math.round(stageW * 0.36))
  const height = Math.max(minSize, Math.round(stageH * 0.42))
  return {
    x: Math.round((stageW - width) / 2),
    y: Math.round((stageH - height) / 2),
    width,
    height,
    rotation: 0,
  }
}

function sanitizeTransform(
  raw: TransformValue,
  stageW: number,
  stageH: number,
  minSize: number
): TransformValue {
  const width = Math.round(clamp(Number.isFinite(raw.width) ? raw.width : minSize, minSize, stageW))
  const height = Math.round(clamp(Number.isFinite(raw.height) ? raw.height : minSize, minSize, stageH))
  const x = Math.round(clamp(Number.isFinite(raw.x) ? raw.x : 0, 0, Math.max(0, stageW - width)))
  const y = Math.round(clamp(Number.isFinite(raw.y) ? raw.y : 0, 0, Math.max(0, stageH - height)))
  const rotation = normalizeAngle(raw.rotation)
  return { x, y, width, height, rotation }
}

function sameTransform(a: TransformValue, b: TransformValue) {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.rotation === b.rotation
  )
}

export function TransformBox({
  label,
  stageWidth = 320,
  stageHeight = 200,
  minSize = 24,
  defaultLocked = false,
  children,
  disabled,
  ...props
}: TransformBoxProps) {
  const safeW = Number.isFinite(stageWidth) && stageWidth > 40 ? Math.round(stageWidth) : 320
  const safeH = Number.isFinite(stageHeight) && stageHeight > 40 ? Math.round(stageHeight) : 200
  const safeMin = Math.round(clamp(Number.isFinite(minSize) ? minSize : 24, 12, Math.min(safeW, safeH) / 2))

  const initialRef = useRef<TransformValue | null>(null)
  if (initialRef.current === null) {
    initialRef.current = props.defaultValue ?? props.value ?? defaultTransform(safeW, safeH, safeMin)
  }
  const baseline = sanitizeTransform(initialRef.current, safeW, safeH, safeMin)
  const [raw, setTransform] = useValue<TransformValue>(props, baseline)
  const current = sanitizeTransform(raw, safeW, safeH, safeMin)

  const [selected, setSelected] = useState(true)
  const [locked, setLocked] = useState(defaultLocked)
  const [dragKind, setDragKind] = useState<'move' | 'resize' | 'rotate' | null>(null)
  const [draft, setDraft] = useState<{ field: FieldKey; text: string } | null>(null)
  const [notice, setNotice] = useState('')

  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragMode | null>(null)
  const latestRef = useRef(current)
  latestRef.current = current
  const lockedRef = useRef(locked)
  lockedRef.current = locked
  const hintId = useId()

  function emit(nextRaw: TransformValue) {
    const next = sanitizeTransform(nextRaw, safeW, safeH, safeMin)
    latestRef.current = next
    setTransform(next)
  }

  function pointerToStage(clientX: number, clientY: number) {
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 }
    return {
      x: ((clientX - rect.left) / rect.width) * safeW,
      y: ((clientY - rect.top) / rect.height) * safeH,
    }
  }

  function startMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    fromPointer(e.currentTarget)
    e.currentTarget.focus({ preventScroll: true })
    setSelected(true)
    const pt = pointerToStage(e.clientX, e.clientY)
    dragRef.current = { kind: 'move', startX: pt.x, startY: pt.y, orig: latestRef.current }
    setDragKind('move')
    e.currentTarget.setPointerCapture(e.pointerId)
    holdSelection(e.currentTarget)
  }

  function startResize(corner: Corner, sx: -1 | 1, sy: -1 | 1, e: ReactPointerEvent<HTMLButtonElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    fromPointer(e.currentTarget)
    e.currentTarget.focus({ preventScroll: true })
    setSelected(true)

    const cur = latestRef.current
    const rad = (cur.rotation * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const cx = cur.x + cur.width / 2
    const cy = cur.y + cur.height / 2

    // Opposite corner stays pinned in stage coordinates even while the box is rotated.
    const axLocal = -sx * (cur.width / 2)
    const ayLocal = -sy * (cur.height / 2)
    const anchorX = cx + axLocal * cos - ayLocal * sin
    const anchorY = cy + axLocal * sin + ayLocal * cos

    dragRef.current = {
      kind: 'resize',
      corner,
      sx,
      sy,
      anchorX,
      anchorY,
      origW: cur.width,
      origH: cur.height,
      rad,
      rotation: cur.rotation,
    }
    setDragKind('resize')
    e.currentTarget.setPointerCapture(e.pointerId)
    holdSelection(e.currentTarget)
  }

  function startRotate(e: ReactPointerEvent<HTMLButtonElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    fromPointer(e.currentTarget)
    e.currentTarget.focus({ preventScroll: true })
    setSelected(true)
    const cur = latestRef.current
    dragRef.current = {
      kind: 'rotate',
      centerX: cur.x + cur.width / 2,
      centerY: cur.y + cur.height / 2,
    }
    setDragKind('rotate')
    e.currentTarget.setPointerCapture(e.pointerId)
    holdSelection(e.currentTarget)
  }

  function handleDragMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const mode = dragRef.current
    if (disabled || !mode || !e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const pt = pointerToStage(e.clientX, e.clientY)

    if (mode.kind === 'move') {
      const dx = pt.x - mode.startX
      const dy = pt.y - mode.startY
      emit({
        ...mode.orig,
        x: mode.orig.x + dx,
        y: mode.orig.y + dy,
      })
      return
    }

    if (mode.kind === 'rotate') {
      const rawDeg = (Math.atan2(pt.y - mode.centerY, pt.x - mode.centerX) * 180) / Math.PI + 90
      const snapped = e.shiftKey ? Math.round(rawDeg / 15) * 15 : rawDeg
      emit({ ...latestRef.current, rotation: normalizeAngle(snapped) })
      return
    }

    // Rotated corner resize in local box coordinates.
    const cos = Math.cos(mode.rad)
    const sin = Math.sin(mode.rad)
    const vx = pt.x - mode.anchorX
    const vy = pt.y - mode.anchorY
    const localX = vx * cos + vy * sin
    const localY = -vx * sin + vy * cos

    let nextW = clamp(mode.sx * localX, safeMin, safeW)
    let nextH = clamp(mode.sy * localY, safeMin, safeH)

    if (lockedRef.current || e.shiftKey) {
      const ratio = mode.origW / Math.max(1, mode.origH)
      if (nextW / mode.origW >= nextH / mode.origH) {
        nextH = nextW / ratio
      } else {
        nextW = nextH * ratio
      }
      if (nextW < safeMin) {
        nextW = safeMin
        nextH = nextW / ratio
      }
      if (nextH < safeMin) {
        nextH = safeMin
        nextW = nextH * ratio
      }
      if (nextW > safeW) {
        nextW = safeW
        nextH = nextW / ratio
      }
      if (nextH > safeH) {
        nextH = safeH
        nextW = nextH * ratio
      }
    }

    const halfX = mode.sx * (nextW / 2)
    const halfY = mode.sy * (nextH / 2)
    const cx = mode.anchorX + halfX * cos - halfY * sin
    const cy = mode.anchorY + halfX * sin + halfY * cos

    emit({
      x: cx - nextW / 2,
      y: cy - nextH / 2,
      width: nextW,
      height: nextH,
      rotation: mode.rotation,
    })
  }

  function finishDrag(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    dragRef.current = null
    setDragKind(null)
  }

  function scaleCentered(delta: number) {
    const cur = latestRef.current
    const ratio = cur.width / Math.max(1, cur.height)
    let nextW = clamp(cur.width + delta, safeMin, safeW)
    let nextH = lockedRef.current
      ? clamp(Math.round(nextW / ratio), safeMin, safeH)
      : clamp(cur.height + delta, safeMin, safeH)
    if (lockedRef.current) {
      nextW = clamp(Math.round(nextH * ratio), safeMin, safeW)
    }
    const cx = cur.x + cur.width / 2
    const cy = cur.y + cur.height / 2
    emit({
      ...cur,
      x: cx - nextW / 2,
      y: cy - nextH / 2,
      width: nextW,
      height: nextH,
    })
  }

  function handleBodyKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    const cur = latestRef.current
    const step = e.shiftKey ? 10 : 1

    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      emit({ ...cur, x: cur.x - step })
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      emit({ ...cur, x: cur.x + step })
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      emit({ ...cur, y: cur.y - step })
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      emit({ ...cur, y: cur.y + step })
    } else if (e.key === '[' || e.key === '{') {
      e.preventDefault()
      emit({ ...cur, rotation: normalizeAngle(cur.rotation - (e.shiftKey ? 15 : 1)) })
    } else if (e.key === ']' || e.key === '}') {
      e.preventDefault()
      emit({ ...cur, rotation: normalizeAngle(cur.rotation + (e.shiftKey ? 15 : 1)) })
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      scaleCentered(e.shiftKey ? 10 : 2)
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      scaleCentered(e.shiftKey ? -10 : -2)
    } else if (e.key === '0') {
      e.preventDefault()
      emit({ ...cur, rotation: 0 })
    }
  }

  function handleCornerKeyDown(sx: -1 | 1, sy: -1 | 1, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    const cur = latestRef.current
    const step = e.shiftKey ? 10 : 1
    let dw = 0
    let dh = 0
    if (e.key === 'ArrowLeft') dw = -sx * step
    else if (e.key === 'ArrowRight') dw = sx * step
    else if (e.key === 'ArrowUp') dh = -sy * step
    else if (e.key === 'ArrowDown') dh = sy * step
    else return

    e.preventDefault()
    const ratio = cur.width / Math.max(1, cur.height)
    let nextW = clamp(cur.width + dw, safeMin, safeW)
    let nextH = clamp(cur.height + dh, safeMin, safeH)
    if (lockedRef.current) {
      if (dw !== 0) nextH = clamp(Math.round(nextW / ratio), safeMin, safeH)
      else nextW = clamp(Math.round(nextH * ratio), safeMin, safeW)
    }
    const dx = sx < 0 ? cur.width - nextW : 0
    const dy = sy < 0 ? cur.height - nextH : 0
    emit({ ...cur, x: cur.x + dx, y: cur.y + dy, width: nextW, height: nextH })
  }

  function handleRotateKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    const cur = latestRef.current
    const step = e.shiftKey ? 15 : 1
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      emit({ ...cur, rotation: normalizeAngle(cur.rotation - step) })
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      emit({ ...cur, rotation: normalizeAngle(cur.rotation + step) })
    } else if (e.key === 'Home') {
      e.preventDefault()
      emit({ ...cur, rotation: -180 })
    } else if (e.key === 'End') {
      e.preventDefault()
      emit({ ...cur, rotation: 180 })
    } else if (e.key === 'Enter' || e.key === '0') {
      e.preventDefault()
      emit({ ...cur, rotation: 0 })
    }
  }

  function applyField(field: FieldKey, value: number) {
    const cur = latestRef.current
    if (field === 'width') {
      const nextW = clamp(Math.round(value), safeMin, safeW)
      if (lockedRef.current) {
        const ratio = cur.width / Math.max(1, cur.height)
        const nextH = clamp(Math.round(nextW / ratio), safeMin, safeH)
        emit({ ...cur, width: nextW, height: nextH })
      } else {
        emit({ ...cur, width: nextW })
      }
      return
    }
    if (field === 'height') {
      const nextH = clamp(Math.round(value), safeMin, safeH)
      if (lockedRef.current) {
        const ratio = cur.width / Math.max(1, cur.height)
        const nextW = clamp(Math.round(nextH * ratio), safeMin, safeW)
        emit({ ...cur, width: nextW, height: nextH })
      } else {
        emit({ ...cur, height: nextH })
      }
      return
    }
    if (field === 'rotation') {
      emit({ ...cur, rotation: normalizeAngle(value) })
      return
    }
    emit({ ...cur, [field]: Math.round(value) })
  }

  function commitDraft() {
    if (!draft) return
    const { field, text } = draft
    setDraft(null)
    const trimmed = text.trim()
    if (!trimmed) return
    const parsed = Number(trimmed)
    if (Number.isFinite(parsed)) applyField(field, parsed)
  }

  const cx = current.x + current.width / 2
  const cy = current.y + current.height / 2
  const alignedCenterX = Math.abs(cx - safeW / 2) <= 1
  const alignedCenterY = Math.abs(cy - safeH / 2) <= 1
  const isDefault = sameTransform(current, baseline)

  const fields: readonly { key: FieldKey; tag: string; aria: string; suffix?: string }[] = [
    { key: 'x', tag: 'X', aria: 'X position' },
    { key: 'y', tag: 'Y', aria: 'Y position' },
    { key: 'width', tag: 'W', aria: 'Width' },
    { key: 'height', tag: 'H', aria: 'Height' },
    { key: 'rotation', tag: 'R', aria: 'Rotation degrees', suffix: '°' },
  ]

  return (
    <div
      className="iris ir-transform-box"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
      data-dragging={dragKind || undefined}
    >
      <div className="ir-transform-box-head">
        <span className="ir-transform-box-title ir-cut">{label}</span>
        <span className="ir-value ir-transform-box-summary">
          {current.width} × {current.height} · {current.rotation}°
        </span>
      </div>

      <span className="ir-sr" id={hintId}>
        Use arrow keys to move by 1, Shift with arrows for 10, bracket keys to rotate, Shift with brackets for 15
        degrees, plus or minus to scale, and zero to reset rotation.
      </span>

      <div
        className="ir-transform-box-board"
        data-dragging={dragKind !== null || undefined}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget && !disabled) {
            setSelected(false)
          }
        }}
      >
        <div
          ref={stageRef}
          className="ir-transform-box-stage"
          style={{ aspectRatio: `${safeW} / ${safeH}` }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && !disabled) {
              setSelected(false)
            }
          }}
        >
        <i
          className="ir-transform-box-axis ir-transform-box-axis-x"
          data-lit={alignedCenterX || undefined}
          aria-hidden
        />
        <i
          className="ir-transform-box-axis ir-transform-box-axis-y"
          data-lit={alignedCenterY || undefined}
          aria-hidden
        />

        <div
          className="ir-transform-box-frame"
          data-selected={selected || undefined}
          data-dragging={dragKind !== null || undefined}
          style={{
            left: `${(current.x / safeW) * 100}%`,
            top: `${(current.y / safeH) * 100}%`,
            width: `${(current.width / safeW) * 100}%`,
            height: `${(current.height / safeH) * 100}%`,
            transform: `rotate(${current.rotation}deg)`,
          }}
        >
          <button
            type="button"
            disabled={disabled}
            className="ir-transform-box-body"
            aria-label={`${typeof children === 'string' && children.trim() ? children.trim() + ', ' : ''}${label} object, X ${current.x}, Y ${current.y}, ${current.width} by ${current.height}, rotated ${current.rotation} degrees`}
            aria-describedby={hintId}
            onFocus={() => setSelected(true)}
            onPointerDown={startMove}
            onPointerMove={handleDragMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onLostPointerCapture={() => {
              dragRef.current = null
              setDragKind(null)
            }}
            onKeyDown={handleBodyKeyDown}
          >
            {children ? (
              <span className="ir-transform-box-content" aria-hidden={typeof children === 'string' ? undefined : true}>{children}</span>
            ) : (
              <span className="ir-transform-box-pivot" aria-hidden />
            )}
          </button>

          {selected && (
            <>
              <span className="ir-transform-box-stem" aria-hidden />
              <button
                type="button"
                disabled={disabled}
                className="ir-transform-box-rotate"
                aria-label={`Rotate handle, ${current.rotation} degrees`}
                onFocus={() => setSelected(true)}
                onPointerDown={startRotate}
                onPointerMove={handleDragMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                onLostPointerCapture={() => {
                  dragRef.current = null
                  setDragKind(null)
                }}
                onKeyDown={handleRotateKeyDown}
              />

              {CORNERS.map(({ id, label: cornerLabel, sx, sy }) => (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  className="ir-transform-box-handle"
                  data-corner={id}
                  aria-label={cornerLabel}
                  onFocus={() => setSelected(true)}
                  onPointerDown={(e) => startResize(id, sx, sy, e)}
                  onPointerMove={handleDragMove}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                  onLostPointerCapture={() => {
                    dragRef.current = null
                    setDragKind(null)
                  }}
                  onKeyDown={(e) => handleCornerKeyDown(sx, sy, e)}
                />
              ))}
            </>
          )}
        </div>
        </div>
      </div>

      <div className="ir-transform-box-inspector">
        <div className="ir-transform-box-fields">
          {fields.map(({ key, tag, aria, suffix }) => {
            const valueText = draft?.field === key ? draft.text : String(current[key])
            return (
              <div key={key} className="ir-transform-box-num" data-disabled={disabled || undefined}>
                <span className="ir-transform-box-tag" aria-hidden>
                  {tag}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label={aria}
                  disabled={disabled}
                  value={valueText}
                  onFocus={() => setDraft({ field: key, text: String(current[key]) })}
                  onChange={(e) => {
                    const nextText = e.target.value
                    setDraft({ field: key, text: nextText })
                    if (/^-?\d+$/.test(nextText.trim())) {
                      applyField(key, Number(nextText.trim()))
                    }
                  }}
                  onBlur={commitDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      commitDraft()
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      setDraft(null)
                    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault()
                      const step = e.shiftKey ? (key === 'rotation' ? 15 : 10) : 1
                      const dir = e.key === 'ArrowUp' ? 1 : -1
                      setDraft(null)
                      applyField(key, current[key] + dir * step)
                    }
                  }}
                />
                {suffix && (
                  <span className="ir-transform-box-unit" aria-hidden>
                    {suffix}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        <div className="ir-compact ir-transform-box-actions">
          <ActionKey
            aria-label={locked ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
            aria-pressed={locked}
            title={locked ? 'Aspect ratio locked' : 'Lock aspect ratio'}
            disabled={disabled}
            onClick={() => {
              const next = !locked
              setLocked(next)
              setNotice(next ? 'Aspect ratio locked' : 'Aspect ratio unlocked')
            }}
          >
            {locked ? <Lock size={13} aria-hidden /> : <Unlock size={13} aria-hidden />}
          </ActionKey>
          <ActionKey
            aria-label="Reset transform"
            title="Reset transform"
            disabled={disabled || isDefault}
            onClick={() => {
              emit(baseline)
              setSelected(true)
              respond(stageRef.current, 'glow')
              setNotice('Transform reset')
            }}
          >
            <RotateCcw size={13} aria-hidden />
          </ActionKey>
        </div>
      </div>

      <span className="ir-sr" role="status" aria-live="polite">
        {notice}
      </span>
    </div>
  )
}
