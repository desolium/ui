import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import EyeOff from 'lucide-react/icons/eye-off'
import ImageOff from 'lucide-react/icons/image-off'
import MousePointer2 from 'lucide-react/icons/mouse-pointer-2'
import Redo2 from 'lucide-react/icons/redo-2'
import Square from 'lucide-react/icons/square'
import Trash2 from 'lucide-react/icons/trash-2'
import Undo2 from 'lucide-react/icons/undo-2'
import { fromPointer } from './press'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export type AnnotationType = 'box' | 'arrow' | 'redact'

export interface Annotation {
  id: string
  type: AnnotationType
  x: number
  y: number
  width: number
  height: number
}

export interface AnnotatorProps extends ValueProps<Annotation[]> {
  label: string
  src: string
  alt: string
  disabled?: boolean
}

type Tool = 'select' | AnnotationType
type HandleKind = 'nw' | 'ne' | 'sw' | 'se' | 'start' | 'end'

type DragState =
  | {
      kind: 'draw'
      pointerId: number
      id: string
      type: AnnotationType
      x0: number
      y0: number
      started: boolean
      before: Annotation[]
      prevSelectedId: string | null
      rect: DOMRect
      pendingX: number | null
      pendingY: number | null
      raf: number
    }
  | {
      kind: 'move'
      pointerId: number
      id: string
      startX: number
      startY: number
      orig: Annotation
      moved: boolean
      before: Annotation[]
      rect: DOMRect
      pendingX: number | null
      pendingY: number | null
      raf: number
    }
  | {
      kind: 'resize'
      pointerId: number
      id: string
      handle: HandleKind
      orig: Annotation
      moved: boolean
      before: Annotation[]
      rect: DOMRect
      pendingX: number | null
      pendingY: number | null
      raf: number
    }

const MIN_BOX = 0.02
const MIN_ARROW = 0.03
const MAX_HISTORY = 50
const EMPTY: Annotation[] = []

const round4 = (n: number) => Math.round(n * 10000) / 10000
const pct = (n: number) => round4(n * 100) + '%'

function capturePointer(el: Element, pointerId: number) {
  holdSelection(el)
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // Synthetic or already-ended pointers cannot be captured.
  }
}

function sanitizeMark(mark: Annotation): Annotation {
  const rx = Number.isFinite(mark.x) ? mark.x : 0
  const ry = Number.isFinite(mark.y) ? mark.y : 0
  const rw = Number.isFinite(mark.width) ? mark.width : 0
  const rh = Number.isFinite(mark.height) ? mark.height : 0

  if (mark.type === 'arrow') {
    const x1 = clamp(rx, 0, 1)
    const y1 = clamp(ry, 0, 1)
    const x2 = clamp(rx + rw, 0, 1)
    const y2 = clamp(ry + rh, 0, 1)
    return {
      ...mark,
      x: round4(x1),
      y: round4(y1),
      width: round4(x2 - x1),
      height: round4(y2 - y1),
    }
  }

  const left = clamp(Math.min(rx, rx + rw), 0, 1 - MIN_BOX)
  const top = clamp(Math.min(ry, ry + rh), 0, 1 - MIN_BOX)
  const width = clamp(Math.abs(rw), MIN_BOX, 1 - left)
  const height = clamp(Math.abs(rh), MIN_BOX, 1 - top)
  return {
    ...mark,
    x: round4(left),
    y: round4(top),
    width: round4(width),
    height: round4(height),
  }
}

function moveMark(mark: Annotation, dx: number, dy: number): Annotation {
  if (mark.type === 'arrow') {
    const x1 = mark.x
    const y1 = mark.y
    const x2 = mark.x + mark.width
    const y2 = mark.y + mark.height
    const cdx = clamp(dx, -Math.min(x1, x2), 1 - Math.max(x1, x2))
    const cdy = clamp(dy, -Math.min(y1, y2), 1 - Math.max(y1, y2))
    return {
      ...mark,
      x: round4(x1 + cdx),
      y: round4(y1 + cdy),
    }
  }

  const nx = clamp(mark.x + dx, 0, 1 - mark.width)
  const ny = clamp(mark.y + dy, 0, 1 - mark.height)
  return {
    ...mark,
    x: round4(nx),
    y: round4(ny),
  }
}

function resizeRectByHandle(orig: Annotation, handle: 'nw' | 'ne' | 'sw' | 'se', px: number, py: number) {
  const ax = handle === 'nw' || handle === 'sw' ? orig.x + orig.width : orig.x
  const ay = handle === 'nw' || handle === 'ne' ? orig.y + orig.height : orig.y

  let x1 = Math.min(ax, px)
  let x2 = Math.max(ax, px)
  if (x2 - x1 < MIN_BOX) {
    if (px >= ax) x2 = Math.min(1, ax + MIN_BOX)
    else x1 = Math.max(0, ax - MIN_BOX)
    if (x2 - x1 < MIN_BOX) {
      x1 = Math.max(0, x2 - MIN_BOX)
    }
  }

  let y1 = Math.min(ay, py)
  let y2 = Math.max(ay, py)
  if (y2 - y1 < MIN_BOX) {
    if (py >= ay) y2 = Math.min(1, ay + MIN_BOX)
    else y1 = Math.max(0, ay - MIN_BOX)
    if (y2 - y1 < MIN_BOX) {
      y1 = Math.max(0, y2 - MIN_BOX)
    }
  }

  const nx = clamp(x1, 0, 1 - MIN_BOX)
  const ny = clamp(y1, 0, 1 - MIN_BOX)
  return {
    ...orig,
    x: round4(nx),
    y: round4(ny),
    width: round4(clamp(x2 - nx, MIN_BOX, 1 - nx)),
    height: round4(clamp(y2 - ny, MIN_BOX, 1 - ny)),
  }
}

function resizeArrowByHandle(orig: Annotation, handle: 'start' | 'end', px: number, py: number) {
  if (handle === 'start') {
    const x2 = orig.x + orig.width
    const y2 = orig.y + orig.height
    return {
      ...orig,
      x: round4(px),
      y: round4(py),
      width: round4(x2 - px),
      height: round4(y2 - py),
    }
  }
  return {
    ...orig,
    width: round4(px - orig.x),
    height: round4(py - orig.y),
  }
}

function resizeMarkByKey(mark: Annotation, dx: number, dy: number): Annotation {
  if (mark.type === 'arrow') {
    const nx2 = clamp(mark.x + mark.width + dx, 0, 1)
    const ny2 = clamp(mark.y + mark.height + dy, 0, 1)
    return {
      ...mark,
      width: round4(nx2 - mark.x),
      height: round4(ny2 - mark.y),
    }
  }
  return {
    ...mark,
    width: round4(clamp(mark.width + dx, MIN_BOX, 1 - mark.x)),
    height: round4(clamp(mark.height + dy, MIN_BOX, 1 - mark.y)),
  }
}

function centeredMark(id: string, type: AnnotationType): Annotation {
  if (type === 'arrow') {
    return { id, type, x: 0.38, y: 0.62, width: 0.24, height: -0.24 }
  }
  if (type === 'redact') {
    return { id, type, x: 0.35, y: 0.42, width: 0.3, height: 0.16 }
  }
  return { id, type, x: 0.35, y: 0.35, width: 0.3, height: 0.3 }
}

function markLabel(mark: Annotation, position: number) {
  const name = mark.type === 'redact' ? 'Cover' : mark.type === 'arrow' ? 'Arrow' : 'Box'
  if (mark.type === 'arrow') {
    const x1 = Math.round(mark.x * 100)
    const y1 = Math.round(mark.y * 100)
    const x2 = Math.round((mark.x + mark.width) * 100)
    const y2 = Math.round((mark.y + mark.height) * 100)
    return `${name} ${position}, from ${x1}%, ${y1}% to ${x2}%, ${y2}%`
  }
  const x = Math.round(mark.x * 100)
  const y = Math.round(mark.y * 100)
  const w = Math.round(mark.width * 100)
  const h = Math.round(mark.height * 100)
  return `${name} ${position}, ${x}% from left, ${y}% from top, ${w}% by ${h}%`
}

function arrowGeometry(mark: Annotation, width: number, height: number) {
  const x1 = mark.x * width
  const y1 = mark.y * height
  const x2 = (mark.x + mark.width) * width
  const y2 = (mark.y + mark.height) * height
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 1) {
    return { x1, y1, x2, y2, shaftX2: x2, shaftY2: y2, headPoints: '' }
  }
  const ux = dx / len
  const uy = dy / len
  const head = Math.min(13, Math.max(7, len * 0.35))
  const wing = head * 0.54
  const bx = x2 - ux * head
  const by = y2 - uy * head
  const lx = bx - uy * wing
  const ly = by + ux * wing
  const rx = bx + uy * wing
  const ry = by - ux * wing
  const shaftX2 = x2 - ux * Math.min(2, len * 0.25)
  const shaftY2 = y2 - uy * Math.min(2, len * 0.25)
  return {
    x1,
    y1,
    x2,
    y2,
    shaftX2,
    shaftY2,
    headPoints: `${lx},${ly} ${x2},${y2} ${rx},${ry}`,
  }
}

export function Annotator({ label, src = '', alt = '', disabled, ...props }: AnnotatorProps) {
  const [rawMarks, setRawMarks] = useValue<Annotation[]>(props, EMPTY)
  const marks = useMemo(() => rawMarks.map(sanitizeMark), [rawMarks])

  const [tool, setTool] = useState<Tool>('select')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [history, setHistory] = useState<{
    past: { marks: Annotation[]; selectedId: string | null }[]
    future: { marks: Annotation[]; selectedId: string | null }[]
  }>({
    past: [],
    future: [],
  })
  const [dragging, setDragging] = useState(false)
  const [imgBroken, setImgBroken] = useState(!src)
  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 360 })

  const prefix = useId()
  const hintId = useId()
  const nextIdRef = useRef(0)
  const marksRef = useRef(marks)
  marksRef.current = marks

  const canvasRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const selectBtnRef = useRef<HTMLButtonElement>(null)
  const undoBtnRef = useRef<HTMLButtonElement>(null)
  const redoBtnRef = useRef<HTMLButtonElement>(null)
  const deleteBtnRef = useRef<HTMLButtonElement>(null)
  const markRefs = useRef(new Map<string, HTMLButtonElement>())
  const dragRef = useRef<DragState | null>(null)

  const activeSelectedId = selectedId && marks.some((m) => m.id === selectedId) ? selectedId : null
  const selectedMark = activeSelectedId ? marks.find((m) => m.id === activeSelectedId) ?? null : null

  // Reset image error flag whenever src changes, and detect already-failed cached images.
  useBeforePaint(() => {
    setImgBroken(!src)
  }, [src])

  useEffect(() => {
    const img = imgRef.current
    if (!imgBroken && src && img && img.complete && img.naturalWidth === 0) setImgBroken(true)
  }, [src, imgBroken])

  // Keep SVG pixel viewBox synced to the rendered image box so arrowheads stay undistorted.
  useBeforePaint(() => {
    const node = canvasRef.current
    if (!node) return
    const measure = () => {
      const width = node.clientWidth
      const height = node.clientHeight
      if (width > 0 && height > 0) {
        setCanvasSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height }
        )
      }
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [src, imgBroken])

  function makeId(existing: readonly Annotation[]) {
    const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, '')
    let id = ''
    do {
      nextIdRef.current += 1
      id = `ir-mark-${clean}-${nextIdRef.current}`
    } while (existing.some((m) => m.id === id))
    return id
  }

  const pushPast = useCallback((snapshot: Annotation[], prevSelectedId: string | null) => {
    setHistory((prev) => ({
      past: [...prev.past.slice(-(MAX_HISTORY - 1)), { marks: snapshot, selectedId: prevSelectedId }],
      future: [],
    }))
  }, [])

  const applyMarks = useCallback(
    (next: Annotation[]) => {
      marksRef.current = next
      setRawMarks(next)
    },
    [setRawMarks]
  )

  const commitChange = useCallback(
    (next: Annotation[], prevSelectedId: string | null = activeSelectedId) => {
      pushPast(marksRef.current, prevSelectedId)
      applyMarks(next)
    },
    [activeSelectedId, applyMarks, pushPast]
  )

  function cancelDragRaf(drag: DragState | null) {
    if (drag?.raf) {
      cancelAnimationFrame(drag.raf)
      drag.raf = 0
    }
  }

  useEffect(() => () => cancelDragRaf(dragRef.current), [])

  useEffect(() => {
    if (!disabled || !dragRef.current) return
    const drag = dragRef.current
    cancelDragRaf(drag)
    dragRef.current = null
    setDragging(false)
    applyMarks(drag.before)
    if (drag.kind === 'draw') setSelectedId(drag.prevSelectedId)
  }, [disabled, applyMarks])

  function undo() {
    if (disabled || history.past.length === 0) return
    const previous = history.past[history.past.length - 1]
    const willDisable = history.past.length === 1
    const keepFocus =
      willDisable &&
      undoBtnRef.current !== null &&
      document.activeElement === undoBtnRef.current &&
      !undoBtnRef.current.hasAttribute('data-ir-pointer')
    const apply = () => {
      setHistory({
        past: history.past.slice(0, -1),
        future: [
          { marks: marksRef.current, selectedId: activeSelectedId },
          ...history.future.slice(0, MAX_HISTORY - 1),
        ],
      })
      applyMarks(previous.marks)
      setSelectedId(
        previous.selectedId && previous.marks.some((m) => m.id === previous.selectedId)
          ? previous.selectedId
          : null
      )
    }
    if (keepFocus) {
      flushSync(apply)
      redoBtnRef.current?.focus({ preventScroll: true })
    } else {
      apply()
    }
  }

  function redo() {
    if (disabled || history.future.length === 0) return
    const [next, ...rest] = history.future
    const willDisable = rest.length === 0
    const keepFocus =
      willDisable &&
      redoBtnRef.current !== null &&
      document.activeElement === redoBtnRef.current &&
      !redoBtnRef.current.hasAttribute('data-ir-pointer')
    const apply = () => {
      setHistory({
        past: [
          ...history.past.slice(-(MAX_HISTORY - 1)),
          { marks: marksRef.current, selectedId: activeSelectedId },
        ],
        future: rest,
      })
      applyMarks(next.marks)
      setSelectedId(
        next.selectedId && next.marks.some((m) => m.id === next.selectedId) ? next.selectedId : null
      )
    }
    if (keepFocus) {
      flushSync(apply)
      undoBtnRef.current?.focus({ preventScroll: true })
    } else {
      apply()
    }
  }

  function deleteMark(id: string | null, restoreFocus: boolean) {
    if (disabled || !id) return
    const list = marksRef.current
    const idx = list.findIndex((m) => m.id === id)
    if (idx < 0) return
    const next = list.filter((m) => m.id !== id)
    const fallbackId = next[idx]?.id ?? next[idx - 1]?.id ?? null
    if (restoreFocus) {
      flushSync(() => {
        commitChange(next)
        setSelectedId(fallbackId)
      })
      if (fallbackId) {
        markRefs.current.get(fallbackId)?.focus({ preventScroll: true })
      } else {
        selectBtnRef.current?.focus({ preventScroll: true })
      }
    } else {
      commitChange(next)
      setSelectedId(null)
    }
  }

  function addCentered(type: AnnotationType) {
    if (disabled) return
    const list = marksRef.current
    const id = makeId(list)
    const mark = centeredMark(id, type)
    flushSync(() => {
      commitChange([...list, mark])
      setSelectedId(id)
    })
    markRefs.current.get(id)?.focus({ preventScroll: true })
  }

  function pointInRect(rect: DOMRect, clientX: number, clientY: number) {
    const x = rect.width > 0 ? clamp((clientX - rect.left) / rect.width, 0, 1) : 0
    const y = rect.height > 0 ? clamp((clientY - rect.top) / rect.height, 0, 1) : 0
    return { x, y }
  }

  function applyCanvasPoint(drag: DragState, clientX: number, clientY: number) {
    const { x, y } = pointInRect(drag.rect, clientX, clientY)

    if (drag.kind === 'draw') {
      const dist = Math.hypot(x - drag.x0, y - drag.y0)
      if (!drag.started && dist < 0.01) return
      const justStarted = !drag.started
      drag.started = true
      const draft: Annotation =
        drag.type === 'arrow'
          ? {
              id: drag.id,
              type: 'arrow',
              x: round4(drag.x0),
              y: round4(drag.y0),
              width: round4(x - drag.x0),
              height: round4(y - drag.y0),
            }
          : {
              id: drag.id,
              type: drag.type,
              x: round4(Math.min(drag.x0, x)),
              y: round4(Math.min(drag.y0, y)),
              width: round4(Math.abs(x - drag.x0)),
              height: round4(Math.abs(y - drag.y0)),
            }
      if (justStarted) setSelectedId(drag.id)
      applyMarks([...drag.before, draft])
      return
    }

    if (drag.kind === 'move') {
      const dx = x - drag.startX
      const dy = y - drag.startY
      if (Math.hypot(dx, dy) > 0.001) drag.moved = true
      const updated = moveMark(drag.orig, dx, dy)
      applyMarks(drag.before.map((m) => (m.id === drag.id ? updated : m)))
      return
    }

    if (drag.kind === 'resize') {
      drag.moved = true
      const updated =
        drag.orig.type === 'arrow'
          ? resizeArrowByHandle(drag.orig, drag.handle as 'start' | 'end', x, y)
          : resizeRectByHandle(drag.orig, drag.handle as 'nw' | 'ne' | 'sw' | 'se', x, y)
      applyMarks(drag.before.map((m) => (m.id === drag.id ? updated : m)))
    }
  }

  const applyCanvasPointRef = useRef(applyCanvasPoint)
  applyCanvasPointRef.current = applyCanvasPoint

  function startDraw(event: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0 || !event.isPrimary) return
    if (tool === 'select') {
      if (event.target === event.currentTarget) setSelectedId(null)
      return
    }
    const node = canvasRef.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    const { x, y } = pointInRect(rect, event.clientX, event.clientY)
    const before = marksRef.current
    const id = makeId(before)
    capturePointer(event.currentTarget, event.pointerId)
    dragRef.current = {
      kind: 'draw',
      pointerId: event.pointerId,
      id,
      type: tool,
      x0: x,
      y0: y,
      started: false,
      before,
      prevSelectedId: activeSelectedId,
      rect,
      pendingX: null,
      pendingY: null,
      raf: 0,
    }
    setDragging(true)
  }

  function startMove(event: ReactPointerEvent<Element>, mark: Annotation) {
    if (disabled || tool !== 'select' || event.button !== 0 || !event.isPrimary) return
    event.stopPropagation()
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const { x, y } = pointInRect(rect, event.clientX, event.clientY)
    setSelectedId(mark.id)
    const btn = markRefs.current.get(mark.id)
    if (btn) {
      fromPointer(btn)
      btn.focus({ preventScroll: true })
    }
    capturePointer(canvas, event.pointerId)
    dragRef.current = {
      kind: 'move',
      pointerId: event.pointerId,
      id: mark.id,
      startX: x,
      startY: y,
      orig: mark,
      moved: false,
      before: marksRef.current,
      rect,
      pendingX: null,
      pendingY: null,
      raf: 0,
    }
    setDragging(true)
  }

  function startResize(event: ReactPointerEvent<HTMLSpanElement>, mark: Annotation, handle: HandleKind) {
    if (disabled || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    event.stopPropagation()
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const btn = markRefs.current.get(mark.id)
    if (btn) {
      fromPointer(btn)
      btn.focus({ preventScroll: true })
    }
    capturePointer(canvas, event.pointerId)
    dragRef.current = {
      kind: 'resize',
      pointerId: event.pointerId,
      id: mark.id,
      handle,
      orig: mark,
      moved: false,
      before: marksRef.current,
      rect,
      pendingX: null,
      pendingY: null,
      raf: 0,
    }
    setDragging(true)
  }

  function handleCanvasMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId || !event.isPrimary) return
    drag.pendingX = event.clientX
    drag.pendingY = event.clientY
    if (!drag.raf) {
      drag.raf = requestAnimationFrame(() => {
        const current = dragRef.current
        if (!current) return
        current.raf = 0
        const px = current.pendingX
        const py = current.pendingY
        current.pendingX = null
        current.pendingY = null
        if (px !== null && py !== null) applyCanvasPointRef.current(current, px, py)
      })
    }
  }

  function finishDrag(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    cancelDragRaf(drag)
    const px = !cancelled ? drag.pendingX : null
    const py = !cancelled ? drag.pendingY : null
    drag.pendingX = null
    drag.pendingY = null
    if (px !== null && py !== null) applyCanvasPoint(drag, px, py)
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }

    if (cancelled) {
      applyMarks(drag.before)
      if (drag.kind === 'draw') setSelectedId(drag.prevSelectedId)
      return
    }

    if (drag.kind === 'draw') {
      if (!drag.started) {
        setSelectedId(null)
        return
      }
      const created = marksRef.current.find((m) => m.id === drag.id)
      const valid =
        created &&
        (created.type === 'arrow'
          ? Math.hypot(created.width, created.height) >= MIN_ARROW
          : created.width >= MIN_BOX || created.height >= MIN_BOX)
      if (!valid || !created) {
        applyMarks(drag.before)
        setSelectedId(drag.prevSelectedId)
        return
      }
      if (created.type !== 'arrow') {
        const clamped = sanitizeMark(created)
        applyMarks([...drag.before, clamped])
      }
      pushPast(drag.before, drag.prevSelectedId)
      const btn = markRefs.current.get(drag.id)
      if (btn) {
        fromPointer(btn)
        btn.focus({ preventScroll: true })
      }
      return
    }

    if (drag.moved) {
      pushPast(drag.before, drag.id)
    }
  }

  function handleMarkKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, mark: Annotation) {
    if (disabled || event.ctrlKey || event.metaKey) return

    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      deleteMark(mark.id, true)
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      setSelectedId(null)
      return
    }

    const step = event.shiftKey ? 0.1 : 0.01
    const vectors: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    if (!(event.key in vectors)) return

    event.preventDefault()
    const [dx, dy] = vectors[event.key]
    const updated = event.altKey ? resizeMarkByKey(mark, dx, dy) : moveMark(mark, dx, dy)
    if (
      updated.x === mark.x &&
      updated.y === mark.y &&
      updated.width === mark.width &&
      updated.height === mark.height
    ) {
      return
    }
    commitChange(marksRef.current.map((m) => (m.id === mark.id ? updated : m)))
  }

  function handleRootKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (disabled || event.defaultPrevented) return
    if (event.key === 'Escape' && dragRef.current) {
      event.preventDefault()
      const drag = dragRef.current
      cancelDragRaf(drag)
      dragRef.current = null
      setDragging(false)
      if (canvasRef.current?.hasPointerCapture(drag.pointerId)) {
        canvasRef.current.releasePointerCapture(drag.pointerId)
      }
      applyMarks(drag.before)
      if (drag.kind === 'draw') setSelectedId(drag.prevSelectedId)
      return
    }
    const mod = event.metaKey || event.ctrlKey
    if (!mod || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault()
      undo()
    } else if ((key === 'z' && event.shiftKey) || key === 'y') {
      event.preventDefault()
      redo()
    }
  }

  const tools: readonly { id: Tool; name: string; icon: typeof MousePointer2 }[] = [
    { id: 'select', name: 'Select', icon: MousePointer2 },
    { id: 'box', name: 'Box', icon: Square },
    { id: 'arrow', name: 'Arrow', icon: ArrowUpRight },
    { id: 'redact', name: 'Cover', icon: EyeOff },
  ]

  const arrows = useMemo(() => marks.filter((m) => m.type === 'arrow'), [marks])

  return (
    <div
      className="iris ir-annotator"
      role="group"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-disabled={disabled || undefined}
      onKeyDown={handleRootKeyDown}
    >
      <div className="ir-annotator-toolbar" role="toolbar" aria-label={`${label} tools`}>
        <div className="ir-annotator-tools">
          {tools.map(({ id, name, icon: Icon }) => (
            <ActionKey
              key={id}
              ref={id === 'select' ? selectBtnRef : undefined}
              aria-label={name}
              aria-pressed={tool === id}
              disabled={disabled}
              onClick={() => setTool(id)}
              onKeyDown={(event) => {
                if (disabled || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
                if (event.key === 'Enter' && id !== 'select') {
                  event.preventDefault()
                  setTool(id)
                  addCentered(id)
                }
              }}
            >
              <Icon size={15} aria-hidden />
              <span className="ir-annotator-tool-label">{name}</span>
            </ActionKey>
          ))}
        </div>
        <div className="ir-annotator-actions">
          <ActionKey
            ref={undoBtnRef}
            aria-label="Undo"
            disabled={disabled || history.past.length === 0}
            onClick={undo}
          >
            <Undo2 size={15} aria-hidden />
          </ActionKey>
          <ActionKey
            ref={redoBtnRef}
            aria-label="Redo"
            disabled={disabled || history.future.length === 0}
            onClick={redo}
          >
            <Redo2 size={15} aria-hidden />
          </ActionKey>
          <ActionKey
            ref={deleteBtnRef}
            aria-label="Delete"
            disabled={disabled || !activeSelectedId}
            onClick={() => {
              const keepFocus =
                deleteBtnRef.current !== null &&
                document.activeElement === deleteBtnRef.current &&
                !deleteBtnRef.current.hasAttribute('data-ir-pointer')
              deleteMark(activeSelectedId, keepFocus)
            }}
          >
            <Trash2 size={15} aria-hidden />
          </ActionKey>
        </div>
      </div>

      <span className="ir-sr" id={hintId}>
        Use arrow keys to move by 1 percent, Shift with arrows for 10 percent, Alt with arrows to resize, and
        Delete to remove.
      </span>

      <div className="ir-annotator-stage" data-dragging={dragging || undefined}>
        <div
          ref={canvasRef}
          className="ir-annotator-canvas"
          data-tool={tool}
          data-disabled={disabled || undefined}
          onPointerDown={startDraw}
          onPointerMove={handleCanvasMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onLostPointerCapture={() => {
            const drag = dragRef.current
            if (!drag) return
            cancelDragRaf(drag)
            dragRef.current = null
            setDragging(false)
            if (drag.kind === 'draw') {
              if (!drag.started) {
                setSelectedId(drag.prevSelectedId)
                return
              }
              const created = marksRef.current.find((m) => m.id === drag.id)
              const valid =
                created &&
                (created.type === 'arrow'
                  ? Math.hypot(created.width, created.height) >= MIN_ARROW
                  : created.width >= MIN_BOX || created.height >= MIN_BOX)
              if (!valid || !created) {
                applyMarks(drag.before)
                setSelectedId(drag.prevSelectedId)
                return
              }
              if (created.type !== 'arrow') {
                applyMarks([...drag.before, sanitizeMark(created)])
              }
              pushPast(drag.before, drag.prevSelectedId)
            } else if (drag.moved) {
              pushPast(drag.before, drag.id)
            }
          }}
        >
          {!imgBroken ? (
            <img
              ref={imgRef}
              className="ir-annotator-image"
              src={src}
              alt={alt}
              draggable={false}
              onError={() => setImgBroken(true)}
              onLoad={() => {
                setImgBroken(false)
                const node = canvasRef.current
                if (node && node.clientWidth > 0 && node.clientHeight > 0) {
                  setCanvasSize({ width: node.clientWidth, height: node.clientHeight })
                }
              }}
            />
          ) : (
            <div className="ir-annotator-broken" role="img" aria-label={alt || 'Image unavailable'}>
              <ImageOff size={20} aria-hidden />
              <span>{alt || 'Image unavailable'}</span>
            </div>
          )}

          {marks.map((mark, i) => {
            const isSelected = mark.id === activeSelectedId
            if (mark.type === 'arrow') {
              const boxW = Math.max(Math.abs(mark.width), 0.04)
              const boxH = Math.max(Math.abs(mark.height), 0.04)
              const midX = mark.x + mark.width / 2
              const midY = mark.y + mark.height / 2
              return (
                <button
                  key={mark.id}
                  ref={(node) => {
                    if (node) markRefs.current.set(mark.id, node)
                    else markRefs.current.delete(mark.id)
                  }}
                  type="button"
                  disabled={disabled}
                  className="ir-annotator-mark ir-annotator-mark-arrow"
                  data-selected={isSelected || undefined}
                  aria-label={markLabel(mark, i + 1)}
                  aria-describedby={hintId}
                  style={{
                    left: pct(clamp(midX - boxW / 2, 0, 1 - boxW)),
                    top: pct(clamp(midY - boxH / 2, 0, 1 - boxH)),
                    width: pct(boxW),
                    height: pct(boxH),
                  }}
                  onFocus={() => setSelectedId(mark.id)}
                  onKeyDown={(e) => handleMarkKeyDown(e, mark)}
                />
              )
            }

            return (
              <button
                key={mark.id}
                ref={(node) => {
                  if (node) markRefs.current.set(mark.id, node)
                  else markRefs.current.delete(mark.id)
                }}
                type="button"
                disabled={disabled}
                className={
                  'ir-annotator-mark ir-annotator-mark-rect ' +
                  (mark.type === 'redact' ? 'ir-annotator-mark-redact' : 'ir-annotator-mark-box')
                }
                data-selected={isSelected || undefined}
                aria-label={markLabel(mark, i + 1)}
                aria-describedby={hintId}
                style={{
                  left: pct(mark.x),
                  top: pct(mark.y),
                  width: pct(mark.width),
                  height: pct(mark.height),
                }}
                onFocus={() => setSelectedId(mark.id)}
                onPointerDown={(e) => startMove(e, mark)}
                onKeyDown={(e) => handleMarkKeyDown(e, mark)}
              />
            )
          })}

          {arrows.length > 0 && (
            <svg
              className="ir-annotator-svg"
              viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
              aria-hidden
            >
              {arrows.map((mark) => {
                const g = arrowGeometry(mark, canvasSize.width, canvasSize.height)
                return (
                  <g key={mark.id}>
                    <line
                      x1={g.x1}
                      y1={g.y1}
                      x2={g.shaftX2}
                      y2={g.shaftY2}
                      stroke="var(--iris-inverse)"
                      strokeWidth={5.5}
                      strokeLinecap="round"
                    />
                    {g.headPoints && (
                      <polyline
                        points={g.headPoints}
                        fill="none"
                        stroke="var(--iris-inverse)"
                        strokeWidth={5.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <line
                      x1={g.x1}
                      y1={g.y1}
                      x2={g.shaftX2}
                      y2={g.shaftY2}
                      stroke="var(--iris-primary)"
                      strokeWidth={2.25}
                      strokeLinecap="round"
                    />
                    {g.headPoints && (
                      <polyline
                        points={g.headPoints}
                        fill="none"
                        stroke="var(--iris-primary)"
                        strokeWidth={2.25}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <line
                      className="ir-annotator-arrow-hit"
                      x1={g.x1}
                      y1={g.y1}
                      x2={g.x2}
                      y2={g.y2}
                      onPointerDown={(e) => startMove(e, mark)}
                    />
                  </g>
                )
              })}
            </svg>
          )}

          {!disabled &&
            selectedMark &&
            (selectedMark.type === 'arrow' ? (
              <>
                <span
                  className="ir-annotator-handle"
                  data-handle="start"
                  style={{ left: pct(selectedMark.x), top: pct(selectedMark.y) }}
                  onPointerDown={(e) => startResize(e, selectedMark, 'start')}
                />
                <span
                  className="ir-annotator-handle"
                  data-handle="end"
                  style={{
                    left: pct(selectedMark.x + selectedMark.width),
                    top: pct(selectedMark.y + selectedMark.height),
                  }}
                  onPointerDown={(e) => startResize(e, selectedMark, 'end')}
                />
              </>
            ) : (
              (
                [
                  ['nw', selectedMark.x, selectedMark.y],
                  ['ne', selectedMark.x + selectedMark.width, selectedMark.y],
                  ['sw', selectedMark.x, selectedMark.y + selectedMark.height],
                  ['se', selectedMark.x + selectedMark.width, selectedMark.y + selectedMark.height],
                ] as const
              ).map(([handle, hx, hy]) => (
                <span
                  key={handle}
                  className="ir-annotator-handle"
                  data-handle={handle}
                  style={{ left: pct(hx), top: pct(hy) }}
                  onPointerDown={(e) => startResize(e, selectedMark, handle)}
                />
              ))
            ))}
        </div>
      </div>
    </div>
  )
}
