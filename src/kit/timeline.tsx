import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import ZoomIn from 'lucide-react/icons/zoom-in'
import ZoomOut from 'lucide-react/icons/zoom-out'
import { ActionKey, clamp, holdSelection, useValue } from './shared'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'

export interface TimelineTrack {
  id: string
  label: string
}

export interface TimelineClip {
  id: string
  track: string
  label: string
  start: number
  end: number
}

export interface TimelineProps {
  label: string
  duration: number
  tracks: readonly TimelineTrack[]
  clips?: readonly TimelineClip[]
  defaultClips?: readonly TimelineClip[]
  onClipsChange?: (clips: TimelineClip[]) => void
  snap?: number
  time?: number
  onTimeChange?: (time: number) => void
  zoom?: number
  defaultZoom?: number
  onZoomChange?: (zoom: number) => void
  maxZoom?: number
  disabled?: boolean
}

const EPS = 1e-9
const ZOOM_STOPS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32]
/** Width of the band at each end where a drag scrolls the tracks. */
const EDGE = 28
// The first paint on a server has no layout to measure.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

function precisionOf(n: number) {
  const [base, exp = '0'] = String(n).split('e')
  return Math.max(0, (base.split('.')[1]?.length ?? 0) - Number(exp))
}

function formatSeconds(v: number) {
  return String(Number(v.toFixed(3)))
}

function describeClip(label: string, start: number, end: number) {
  return `${label}, ${formatSeconds(start)} to ${formatSeconds(end)} seconds`
}

function buildTicks(duration: number, zoom: number) {
  const candidates = [0.25, 0.5, 1, 2, 2.5, 5, 10, 15, 30, 60, 120, 300]
  const most = 5 * zoom
  const interval = candidates.find((c) => duration / c <= most) ?? Math.max(1, Math.ceil(duration / most))
  const ticks: number[] = [0]
  for (let t = interval; t < duration - 1e-6; t += interval) {
    ticks.push(Number(t.toFixed(3)))
  }
  if (ticks.length === 1 || duration - ticks[ticks.length - 1] >= interval * 0.4)
    ticks.push(Number(duration.toFixed(3)))
  else ticks[ticks.length - 1] = Number(duration.toFixed(3))
  return ticks
}

interface TrackBounds {
  left: number
  right: number
  leftNeighbor: TimelineClip | null
  rightNeighbor: TimelineClip | null
}

type WallSide = 'left' | 'right' | 'min'

type WallHit =
  | { kind: 'neighbor'; clipId: string; edge: 'start' | 'end' }
  | { kind: 'edge'; trackId: string; edge: 'start' | 'end' }
  | { kind: 'min'; clipId: string }

interface ClipDrag {
  pointerId: number
  clipId: string
  mode: 'move' | 'trim-start' | 'trim-end'
  originX: number
  originScroll: number
  laneWidth: number
  initialClips: TimelineClip[]
  initialClip: TimelineClip
  bounds: TrackBounds
  lastStart: number
  lastEnd: number
  moved: boolean
  wall: WallSide | null
  pendingX: number | null
  raf: number
}

interface RulerDrag {
  pointerId: number
  initialTime: number
  originLeft: number
  width: number
  originScroll: number
  pendingX: number | null
  raf: number
}

interface ScrollZone {
  scroller: HTMLDivElement
  start: number
  end: number
  maxScroll: number
}

export function Timeline({
  label,
  duration,
  tracks = [],
  clips,
  defaultClips,
  onClipsChange,
  snap = 0.25,
  time,
  onTimeChange,
  zoom,
  defaultZoom,
  onZoomChange,
  maxZoom = 8,
  disabled,
}: TimelineProps) {
  const total = duration > 0 && Number.isFinite(duration) ? duration : 1
  const step = snap > 0 && Number.isFinite(snap) ? snap : 0.25
  const minLen = Math.min(step, total)
  const digits = Math.min(6, Math.max(precisionOf(step), precisionOf(total), 3))
  const round = (v: number) => Number(v.toFixed(digits))
  const quantize = (v: number) => round(Math.round(v / step) * step)

  const [localClips, setLocalClips] = useState<TimelineClip[]>(() =>
    (defaultClips ?? []).map((clip) => ({ ...clip }))
  )
  const [localTime, setLocalTime] = useState(0)
  const [dragging, setDragging] = useState<{ id: string; mode: ClipDrag['mode'] } | null>(null)
  const [wallHit, setWallHit] = useState<WallHit | null>(null)
  const [status, setStatus] = useState('')
  const helpId = useId()
  const clipDragRef = useRef<ClipDrag | null>(null)
  const rulerDragRef = useRef<RulerDrag | null>(null)
  const clipRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const edgeRefs = useRef<Map<string, HTMLElement>>(new Map())
  const tickRefs = useRef<{ start: HTMLSpanElement | null; end: HTMLSpanElement | null }>({
    start: null,
    end: null,
  })
  const kbdWallRef = useRef<string | null>(null)

  const currentClips = clips ?? localClips
  const playhead = clamp(time ?? localTime, 0, total)
  const clipsRef = useRef<readonly TimelineClip[]>(currentClips)
  clipsRef.current = currentClips
  const playheadRef = useRef(playhead)
  playheadRef.current = playhead

  const limit = Number.isFinite(maxZoom) ? Math.max(1, maxZoom) : 8
  const [rawZoom, setRawZoom] = useValue(
    { value: zoom, defaultValue: defaultZoom, onValueChange: onZoomChange },
    1
  )
  const scale = Number.isFinite(rawZoom) ? clamp(rawZoom, 1, limit) : 1
  const scaleRef = useRef(scale)
  scaleRef.current = scale
  const ticks = useMemo(() => buildTicks(total, scale), [total, scale])
  const clipsByTrack = useMemo(() => {
    const grouped = new Map<string, TimelineClip[]>()
    for (const clip of currentClips) {
      let bucket = grouped.get(clip.track)
      if (!bucket) {
        bucket = []
        grouped.set(clip.track, bucket)
      }
      bucket.push(clip)
    }
    for (const bucket of grouped.values()) {
      bucket.sort((a, b) => a.start - b.start)
    }
    return grouped
  }, [currentClips])
  const scrollRef = useRef<HTMLDivElement>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<HTMLDivElement>(null)
  // The moment that stays under the pointer, or in place, while the scale changes.
  const anchorRef = useRef<{ time: number; offset: number } | null>(null)
  const scrollZoneRef = useRef<ScrollZone | null>(null)
  const followRef = useRef<{ frame: number; x: number; update: (x: number) => void } | null>(null)

  function measure() {
    const scroller = scrollRef.current
    const board = boardRef.current
    if (!scroller || !board) return null
    const gutter = board.querySelector<HTMLElement>('.ir-timeline-corner')?.offsetWidth ?? 0
    return { scroller, gutter, lanes: board.offsetWidth - gutter, view: scroller.clientWidth - gutter }
  }

  function zoomTo(next: number, pointerX?: number) {
    const target = round(clamp(next, 1, limit))
    const size = measure()
    if (target === scale || !size || size.lanes <= 0) return target !== scale
    const { scroller, gutter, lanes, view } = size
    let offset = view / 2
    if (pointerX !== undefined) {
      offset = clamp(pointerX - scroller.getBoundingClientRect().left - gutter, 0, view)
    } else {
      const head = (playhead / total) * lanes - scroller.scrollLeft
      if (head >= 0 && head <= view) offset = head
    }
    anchorRef.current = { time: ((scroller.scrollLeft + offset) / lanes) * total, offset }
    setRawZoom(target)
    return true
  }

  function stepZoom(direction: 1 | -1) {
    const stops = ZOOM_STOPS.filter((stop) => stop < limit).concat(limit)
    const next =
      direction > 0 ? stops.find((stop) => stop > scale + EPS) : stops.findLast((stop) => stop < scale - EPS)
    if (next === undefined) respond(zoomRef.current, 'edgeX', direction)
    else zoomTo(next)
  }

  useBeforePaint(() => {
    const anchor = anchorRef.current
    anchorRef.current = null
    const size = anchor && measure()
    if (anchor && size) size.scroller.scrollLeft = (anchor.time / total) * size.lanes - anchor.offset
  }, [scale])

  // A wheel with Control or Command, which is also what a trackpad pinch sends.
  const wheelRef = useRef<(event: WheelEvent) => void>(() => {})
  wheelRef.current = (event) => {
    if (limit <= 1 || !(event.ctrlKey || event.metaKey)) return
    event.preventDefault()
    const lines = event.deltaMode === 1 ? 16 : 1
    zoomTo(scale * Math.exp(clamp(-event.deltaY * lines, -60, 60) / 120), event.clientX)
  }
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const onWheel = (event: WheelEvent) => wheelRef.current(event)
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => scroller.removeEventListener('wheel', onWheel)
  }, [])

  // Keep the playhead in view when it moves, never when someone scrolls away from it.
  useEffect(() => {
    if (scaleRef.current <= 1 || rulerDragRef.current || followRef.current) return
    const size = measure()
    if (!size || size.lanes <= size.view + 1) return
    const x = (playhead / total) * size.lanes - size.scroller.scrollLeft
    if (x < 0 || x > size.view) size.scroller.scrollLeft += x - size.view / 2
  }, [playhead, total])

  function captureScrollZone() {
    if (scaleRef.current <= 1) {
      scrollZoneRef.current = null
      return
    }
    const size = measure()
    if (!size || size.lanes <= size.view + 1) {
      scrollZoneRef.current = null
      return
    }
    const box = size.scroller.getBoundingClientRect()
    scrollZoneRef.current = {
      scroller: size.scroller,
      start: box.left + size.gutter + EDGE,
      end: box.right - EDGE,
      maxScroll: Math.max(0, size.scroller.scrollWidth - size.scroller.clientWidth),
    }
  }

  function stopFollowing() {
    if (followRef.current) cancelAnimationFrame(followRef.current.frame)
    followRef.current = null
  }

  // Near an end, a drag keeps scrolling while the pointer rests there — idle otherwise.
  function follow(x: number, update: (x: number) => void) {
    const zone = scrollZoneRef.current
    if (!zone) {
      stopFollowing()
      return
    }
    const push = x > zone.end ? x - zone.end : x < zone.start ? x - zone.start : 0
    const canScroll =
      (push < 0 && zone.scroller.scrollLeft > 0) ||
      (push > 0 && zone.scroller.scrollLeft < zone.maxScroll)
    if (!push || !canScroll) {
      stopFollowing()
      return
    }
    const running = followRef.current
    if (running) {
      running.x = x
      running.update = update
      return
    }
    const state = { frame: 0, x, update }
    followRef.current = state
    const tick = () => {
      const currentZone = scrollZoneRef.current
      if (!currentZone || followRef.current !== state) {
        followRef.current = null
        return
      }
      const delta =
        state.x > currentZone.end
          ? state.x - currentZone.end
          : state.x < currentZone.start
            ? state.x - currentZone.start
            : 0
      if (!delta) {
        followRef.current = null
        return
      }
      const before = currentZone.scroller.scrollLeft
      currentZone.scroller.scrollLeft = before + clamp(delta / 3, -14, 14)
      if (currentZone.scroller.scrollLeft !== before) {
        state.update(state.x)
        state.frame = requestAnimationFrame(tick)
      } else {
        followRef.current = null
      }
    }
    state.frame = requestAnimationFrame(tick)
  }

  function cancelDragRafs() {
    if (clipDragRef.current?.raf) {
      cancelAnimationFrame(clipDragRef.current.raf)
      clipDragRef.current.raf = 0
    }
    if (rulerDragRef.current?.raf) {
      cancelAnimationFrame(rulerDragRef.current.raf)
      rulerDragRef.current.raf = 0
    }
  }

  useEffect(
    () => () => {
      stopFollowing()
      cancelDragRafs()
    },
    []
  )

  useEffect(() => {
    if (!disabled) return
    stopFollowing()
    cancelDragRafs()
    scrollZoneRef.current = null
    clipDragRef.current = null
    rulerDragRef.current = null
    setDragging(null)
    setWallHit(null)
  }, [disabled])

  function setClips(next: TimelineClip[]) {
    clipsRef.current = next
    if (clips === undefined) setLocalClips(next)
    onClipsChange?.(next)
  }

  function setTime(next: number) {
    const clamped = round(clamp(next, 0, total))
    if (Object.is(playheadRef.current, clamped)) return
    playheadRef.current = clamped
    if (time === undefined) setLocalTime(clamped)
    onTimeChange?.(clamped)
  }

  function trackBounds(list: readonly TimelineClip[], clip: TimelineClip): TrackBounds {
    let left = 0
    let right = total
    let leftNeighbor: TimelineClip | null = null
    let rightNeighbor: TimelineClip | null = null
    for (const other of list) {
      if (other.id === clip.id || other.track !== clip.track) continue
      if (other.end <= clip.start + EPS && other.end >= left) {
        if (other.end > left || leftNeighbor === null) {
          left = other.end
          leftNeighbor = other
        }
      }
      if (other.start >= clip.end - EPS && other.start <= right) {
        if (other.start < right || rightNeighbor === null) {
          right = other.start
          rightNeighbor = other
        }
      }
    }
    return {
      left: clamp(left, 0, total),
      right: clamp(right, 0, total),
      leftNeighbor,
      rightNeighbor,
    }
  }

  function computeRange(
    list: readonly TimelineClip[],
    clip: TimelineClip,
    mode: ClipDrag['mode'],
    target: number,
    bounds = trackBounds(list, clip)
  ) {
    const { left, right } = bounds
    if (mode === 'move') {
      const len = round(clip.end - clip.start)
      const maxStart = round(Math.max(left, right - len))
      const nextStart = round(clamp(target, left, maxStart))
      return [nextStart, round(nextStart + len)] as const
    }
    if (mode === 'trim-start') {
      const maxStart = round(Math.max(left, clip.end - minLen))
      const nextStart = round(clamp(target, left, maxStart))
      return [nextStart, clip.end] as const
    }
    const minEnd = round(Math.min(right, clip.start + minLen))
    const nextEnd = round(clamp(target, minEnd, right))
    return [clip.start, nextEnd] as const
  }

  function answerWall(
    clip: TimelineClip,
    side: WallSide,
    bounds: TrackBounds,
    source: 'drag' | 'key',
    clipEl?: Element | null
  ) {
    if (side === 'left') {
      if (bounds.leftNeighbor) {
        respond(clipRefs.current.get(bounds.leftNeighbor.id), 'edgeX', -1)
        setWallHit({ kind: 'neighbor', clipId: bounds.leftNeighbor.id, edge: 'end' })
        return `${clip.label} reached ${bounds.leftNeighbor.label} at ${formatSeconds(bounds.left)} seconds.`
      }
      respond(edgeRefs.current.get(clip.track + ':start'), 'glow')
      respond(tickRefs.current.start, 'edgeX', -1)
      setWallHit({ kind: 'edge', trackId: clip.track, edge: 'start' })
      return `${clip.label} reached the start at ${formatSeconds(bounds.left)} seconds.`
    }
    if (side === 'right') {
      if (bounds.rightNeighbor) {
        respond(clipRefs.current.get(bounds.rightNeighbor.id), 'edgeX', 1)
        setWallHit({ kind: 'neighbor', clipId: bounds.rightNeighbor.id, edge: 'start' })
        return `${clip.label} reached ${bounds.rightNeighbor.label} at ${formatSeconds(bounds.right)} seconds.`
      }
      respond(edgeRefs.current.get(clip.track + ':end'), 'glow')
      respond(tickRefs.current.end, 'edgeX', 1)
      setWallHit({ kind: 'edge', trackId: clip.track, edge: 'end' })
      return `${clip.label} reached the end at ${formatSeconds(bounds.right)} seconds.`
    }
    if (source === 'key') respond(clipEl ?? clipRefs.current.get(clip.id), 'refuse')
    setWallHit({ kind: 'min', clipId: clip.id })
    return `${clip.label} reached minimum length of ${formatSeconds(minLen)} seconds.`
  }

  function applyRange(source: readonly TimelineClip[], clip: TimelineClip, start: number, end: number) {
    const existing = clipsRef.current.find((c) => c.id === clip.id)
    if (existing && Math.abs(existing.start - start) < EPS && Math.abs(existing.end - end) < EPS) return false
    const next = source.map((c) => (c.id === clip.id ? { ...c, start, end } : c))
    setClips(next)
    return true
  }

  function startClipDrag(e: PointerEvent<HTMLDivElement>, clip: TimelineClip) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    const lane = e.currentTarget.parentElement
    if (!lane) return
    const rect = lane.getBoundingClientRect()
    if (rect.width <= 0) return

    const edge =
      e.target instanceof Element ? e.target.closest<HTMLElement>('[data-edge]')?.dataset.edge : undefined
    const mode: ClipDrag['mode'] = edge === 'start' ? 'trim-start' : edge === 'end' ? 'trim-end' : 'move'

    fromPointer(e.currentTarget)
    e.currentTarget.focus({ preventScroll: true })
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic pointer events cannot be captured.
    }
    holdSelection(e.currentTarget)
    kbdWallRef.current = null
    setWallHit(null)
    captureScrollZone()
    const initialClips = currentClips.map((c) => ({ ...c }))
    const initialClip = { ...clip }
    clipDragRef.current = {
      pointerId: e.pointerId,
      clipId: clip.id,
      mode,
      originX: e.clientX,
      originScroll: scrollRef.current?.scrollLeft ?? 0,
      laneWidth: rect.width,
      initialClips,
      initialClip,
      bounds: trackBounds(initialClips, initialClip),
      lastStart: clip.start,
      lastEnd: clip.end,
      moved: false,
      wall: null,
      pendingX: null,
      raf: 0,
    }
    setDragging({ id: clip.id, mode })
  }

  function moveClipDrag(e: PointerEvent<HTMLDivElement>) {
    const active = clipDragRef.current
    if (!active || active.pointerId !== e.pointerId || !e.isPrimary) return
    active.pendingX = e.clientX
    if (!active.raf) {
      active.raf = requestAnimationFrame(() => {
        const current = clipDragRef.current
        if (!current) return
        current.raf = 0
        const x = current.pendingX
        current.pendingX = null
        if (x !== null) {
          dragRef.current.clip(x)
          follow(x, (px) => dragRef.current.clip(px))
        }
      })
    }
  }

  function dragClipTo(clientX: number) {
    const active = clipDragRef.current
    if (!active) return
    const scrolled = (scrollRef.current?.scrollLeft ?? 0) - active.originScroll
    const deltaSeconds = ((clientX - active.originX + scrolled) / active.laneWidth) * total
    const raw =
      active.mode === 'trim-end'
        ? active.initialClip.end + deltaSeconds
        : active.initialClip.start + deltaSeconds
    const bounds = active.bounds
    const [start, end] = computeRange(
      active.initialClips,
      active.initialClip,
      active.mode,
      quantize(raw),
      bounds
    )
    applyRange(active.initialClips, active.initialClip, start, end)
    if (Math.abs(start - active.initialClip.start) > EPS || Math.abs(end - active.initialClip.end) > EPS) {
      active.moved = true
    }

    let nextWall: WallSide | null = null
    if (active.mode === 'move') {
      const len = round(active.initialClip.end - active.initialClip.start)
      const maxStart = round(Math.max(bounds.left, bounds.right - len))
      const atLeft = start <= bounds.left + EPS
      const atRight = start >= maxStart - EPS
      const pushedLeft = raw < bounds.left - EPS
      const pushedRight = raw > maxStart + EPS
      const arrivedLeft = atLeft && active.lastStart > bounds.left + EPS
      const arrivedRight = atRight && active.lastStart < maxStart - EPS
      if (arrivedLeft || (atLeft && pushedLeft)) nextWall = 'left'
      else if (arrivedRight || (atRight && pushedRight)) nextWall = 'right'
      else if (active.wall === 'left' && atLeft) nextWall = 'left'
      else if (active.wall === 'right' && atRight) nextWall = 'right'
    } else if (active.mode === 'trim-start') {
      const maxStart = round(Math.max(bounds.left, active.initialClip.end - minLen))
      const atLeft = start <= bounds.left + EPS
      const hasMinRoom = maxStart > bounds.left + EPS
      const atMin = hasMinRoom && start >= maxStart - EPS
      const pushedLeft = raw < bounds.left - EPS
      const pushedMin = hasMinRoom && raw > maxStart + EPS
      const arrivedLeft = atLeft && active.lastStart > bounds.left + EPS
      const arrivedMin = atMin && active.lastStart < maxStart - EPS
      if (arrivedLeft || (atLeft && pushedLeft)) nextWall = 'left'
      else if (arrivedMin || (atMin && pushedMin)) nextWall = 'min'
      else if (active.wall === 'left' && atLeft) nextWall = 'left'
      else if (active.wall === 'min' && atMin) nextWall = 'min'
    } else {
      const minEnd = round(Math.min(bounds.right, active.initialClip.start + minLen))
      const atRight = end >= bounds.right - EPS
      const hasMinRoom = minEnd < bounds.right - EPS
      const atMin = hasMinRoom && end <= minEnd + EPS
      const pushedRight = raw > bounds.right + EPS
      const pushedMin = hasMinRoom && raw < minEnd - EPS
      const arrivedRight = atRight && active.lastEnd < bounds.right - EPS
      const arrivedMin = atMin && active.lastEnd > minEnd + EPS
      if (arrivedRight || (atRight && pushedRight)) nextWall = 'right'
      else if (arrivedMin || (atMin && pushedMin)) nextWall = 'min'
      else if (active.wall === 'right' && atRight) nextWall = 'right'
      else if (active.wall === 'min' && atMin) nextWall = 'min'
    }

    active.lastStart = start
    active.lastEnd = end

    if (nextWall !== active.wall) {
      active.wall = nextWall
      if (nextWall) {
        setStatus(answerWall(active.initialClip, nextWall, bounds, 'drag'))
      } else {
        setWallHit(null)
      }
    }
  }

  function finishClipDrag(e: PointerEvent<HTMLDivElement>) {
    const active = clipDragRef.current
    if (!active || active.pointerId !== e.pointerId) return
    stopFollowing()
    if (active.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
    const pendingX = active.pendingX
    active.pendingX = null
    if (pendingX !== null) dragClipTo(pendingX)
    scrollZoneRef.current = null
    clipDragRef.current = null
    setDragging(null)
    setWallHit(null)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (active.moved) {
      respond(e.currentTarget, 'glow')
      setStatus(describeClip(active.initialClip.label, active.lastStart, active.lastEnd))
    }
  }

  function cancelClipDrag(e: PointerEvent<HTMLDivElement>) {
    const active = clipDragRef.current
    if (!active || active.pointerId !== e.pointerId) return
    stopFollowing()
    if (active.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
    active.pendingX = null
    scrollZoneRef.current = null
    clipDragRef.current = null
    setDragging(null)
    setWallHit(null)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setClips(active.initialClips)
  }

  function handleClipKeyDown(e: KeyboardEvent<HTMLDivElement>, clip: TimelineClip) {
    if (disabled || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    if (e.metaKey || e.ctrlKey) return
    e.preventDefault()
    const delta = (e.key === 'ArrowRight' ? 1 : -1) * step
    const mode: ClipDrag['mode'] = e.altKey ? 'trim-start' : e.shiftKey ? 'trim-end' : 'move'
    const target = mode === 'trim-end' ? clip.end + delta : clip.start + delta
    const bounds = trackBounds(currentClips, clip)
    const [start, end] = computeRange(currentClips, clip, mode, target, bounds)
    if (applyRange(currentClips, clip, start, end)) {
      kbdWallRef.current = null
      setWallHit(null)
      const size = measure()
      if (size && size.lanes > size.view + 1) {
        const leftPx = (start / total) * size.lanes
        const rightPx = (end / total) * size.lanes
        const pad = 8
        if (delta > 0) {
          if (rightPx > size.scroller.scrollLeft + size.view - pad) {
            size.scroller.scrollLeft = rightPx - size.view + pad
          } else if (leftPx < size.scroller.scrollLeft + pad) {
            size.scroller.scrollLeft = Math.max(0, leftPx - pad)
          }
        } else {
          if (leftPx < size.scroller.scrollLeft + pad) {
            size.scroller.scrollLeft = Math.max(0, leftPx - pad)
          } else if (rightPx > size.scroller.scrollLeft + size.view - pad) {
            size.scroller.scrollLeft = rightPx - size.view + pad
          }
        }
      }
      if (delta < 0 && mode !== 'trim-end' && start <= bounds.left + EPS && clip.start > bounds.left + EPS) {
        const boundary = bounds.leftNeighbor ? bounds.leftNeighbor.label : 'start'
        answerWall(clip, 'left', bounds, 'key', e.currentTarget)
        kbdWallRef.current = clip.id + ':left'
        setStatus(`${describeClip(clip.label, start, end)}, at ${boundary}.`)
      } else if (
        delta > 0 &&
        mode !== 'trim-start' &&
        end >= bounds.right - EPS &&
        clip.end < bounds.right - EPS
      ) {
        const boundary = bounds.rightNeighbor ? bounds.rightNeighbor.label : 'end'
        answerWall(clip, 'right', bounds, 'key', e.currentTarget)
        kbdWallRef.current = clip.id + ':right'
        setStatus(`${describeClip(clip.label, start, end)}, at ${boundary}.`)
      } else {
        setStatus(describeClip(clip.label, start, end))
      }
      return
    }
    if (e.repeat) return
    const side: WallSide =
      mode === 'move'
        ? delta < 0
          ? 'left'
          : 'right'
        : mode === 'trim-start'
          ? delta < 0
            ? 'left'
            : 'min'
          : delta > 0
            ? 'right'
            : 'min'
    const message = answerWall(clip, side, bounds, 'key', e.currentTarget)
    const wallKey = clip.id + ':' + side
    if (kbdWallRef.current !== wallKey) {
      kbdWallRef.current = wallKey
      setStatus(message)
    }
  }

  const rulerRef = useRef<HTMLDivElement>(null)
  function scrubTo(clientX: number) {
    const active = rulerDragRef.current
    if (active && active.width > 0) {
      const scrolled = (scrollRef.current?.scrollLeft ?? 0) - active.originScroll
      setTime(quantize(clamp((clientX - active.originLeft + scrolled) / active.width, 0, 1) * total))
      return
    }
    const rect = rulerRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    setTime(quantize(clamp((clientX - rect.left) / rect.width, 0, 1) * total))
  }

  // A resting pointer sends no events, so the scrolling loop reads the latest handlers here.
  const dragRef = useRef({ clip: dragClipTo, ruler: scrubTo })
  dragRef.current = { clip: dragClipTo, ruler: scrubTo }

  function startRulerDrag(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    fromPointer(e.currentTarget)
    e.currentTarget.focus({ preventScroll: true })
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic pointer events cannot be captured.
    }
    holdSelection(e.currentTarget)
    captureScrollZone()
    rulerDragRef.current = {
      pointerId: e.pointerId,
      initialTime: playheadRef.current,
      originLeft: rect.left,
      width: rect.width,
      originScroll: scrollRef.current?.scrollLeft ?? 0,
      pendingX: null,
      raf: 0,
    }
    scrubTo(e.clientX)
  }

  function moveRulerDrag(e: PointerEvent<HTMLDivElement>) {
    const active = rulerDragRef.current
    if (!active || active.pointerId !== e.pointerId || !e.isPrimary) return
    active.pendingX = e.clientX
    if (!active.raf) {
      active.raf = requestAnimationFrame(() => {
        const current = rulerDragRef.current
        if (!current) return
        current.raf = 0
        const x = current.pendingX
        current.pendingX = null
        if (x !== null) {
          dragRef.current.ruler(x)
          follow(x, (px) => dragRef.current.ruler(px))
        }
      })
    }
  }

  function finishRulerDrag(e: PointerEvent<HTMLDivElement>) {
    const active = rulerDragRef.current
    if (!active || active.pointerId !== e.pointerId) return
    stopFollowing()
    if (active.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
    const pendingX = active.pendingX
    active.pendingX = null
    if (pendingX !== null) scrubTo(pendingX)
    scrollZoneRef.current = null
    rulerDragRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  function cancelRulerDrag(e: PointerEvent<HTMLDivElement>) {
    const active = rulerDragRef.current
    if (!active || active.pointerId !== e.pointerId) return
    stopFollowing()
    if (active.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
    active.pendingX = null
    scrollZoneRef.current = null
    rulerDragRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setTime(active.initialTime)
  }

  function handleRulerKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return
    let next: number | null = null
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = playhead - step
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = playhead + step
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = total
    if (next === null) return
    e.preventDefault()
    setTime(next)
  }

  return (
    <div
      className="iris ir-timeline"
      role="group"
      aria-label={label}
      data-disabled={disabled || undefined}
      data-dragging={dragging?.mode || undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (clipDragRef.current) {
            e.preventDefault()
            const active = clipDragRef.current
            stopFollowing()
            cancelDragRafs()
            scrollZoneRef.current = null
            clipDragRef.current = null
            setDragging(null)
            setWallHit(null)
            const clipEl = clipRefs.current.get(active.clipId)
            if (clipEl?.hasPointerCapture(active.pointerId)) {
              clipEl.releasePointerCapture(active.pointerId)
            }
            setClips(active.initialClips)
            return
          }
          if (rulerDragRef.current) {
            e.preventDefault()
            const active = rulerDragRef.current
            stopFollowing()
            cancelDragRafs()
            scrollZoneRef.current = null
            rulerDragRef.current = null
            if (rulerRef.current?.hasPointerCapture(active.pointerId)) {
              rulerRef.current.releasePointerCapture(active.pointerId)
            }
            setTime(active.initialTime)
            return
          }
        }
        if (limit <= 1 || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
        if (e.key === '+' || e.key === '=') stepZoom(1)
        else if (e.key === '-' || e.key === '_') stepZoom(-1)
        else if (e.key === '0') zoomTo(1)
        else return
        e.preventDefault()
      }}
    >
      <div className="ir-row ir-timeline-head">
        <span className="ir-cut">{label}</span>
        <span className="ir-value">
          {playhead.toFixed(2)}s / {total.toFixed(2)}s
        </span>
        {limit > 1 && (
          <div ref={zoomRef} className="ir-timeline-zoom" role="group" aria-label="Zoom">
            <ActionKey
              aria-label="Zoom out"
              aria-disabled={scale <= 1 || undefined}
              onClick={() => stepZoom(-1)}
            >
              <ZoomOut size={14} aria-hidden />
            </ActionKey>
            <button
              type="button"
              {...pressFeedback}
              className="ir-value ir-timeline-zoom-value"
              aria-label={`Zoom ${Math.round(scale * 100)}%, show everything`}
              onClick={() => zoomTo(1)}
            >
              <span className="ir-contact">{Math.round(scale * 100)}%</span>
            </button>
            <ActionKey
              aria-label="Zoom in"
              aria-disabled={scale >= limit || undefined}
              onClick={() => stepZoom(1)}
            >
              <ZoomIn size={14} aria-hidden />
            </ActionKey>
          </div>
        )}
      </div>
      <span className="ir-sr" id={helpId}>
        Use Left and Right arrows to move by one snap, Shift with arrows to trim the end, or Alt with arrows
        to trim the start.
      </span>
      <span className="ir-sr" role="status">
        {status}
      </span>
      <div ref={scrollRef} className="ir-timeline-scroll" data-zoomed={scale > 1 || undefined}>
        <div ref={boardRef} className="ir-timeline-board" style={{ '--ir-zoom': scale } as CSSProperties}>
          <div className="ir-timeline-corner" aria-hidden>
            <span>{formatSeconds(step)}s</span>
          </div>
          <div
            ref={rulerRef}
            className="ir-timeline-ruler"
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label + ' playhead'}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={playhead}
            aria-valuetext={formatSeconds(playhead) + ' seconds'}
            aria-disabled={disabled || undefined}
            onKeyDown={handleRulerKeyDown}
            onPointerDown={startRulerDrag}
            onPointerMove={moveRulerDrag}
            onPointerUp={finishRulerDrag}
            onPointerCancel={cancelRulerDrag}
            onLostPointerCapture={finishRulerDrag}
          >
            {ticks.map((tick) => {
              const left = (tick / total) * 100
              const edge = tick === 0 ? 'start' : Math.abs(tick - total) < EPS ? 'end' : undefined
              return (
                <span
                  key={tick}
                  ref={
                    edge === 'start'
                      ? (node) => {
                          tickRefs.current.start = node
                        }
                      : edge === 'end'
                        ? (node) => {
                            tickRefs.current.end = node
                          }
                        : undefined
                  }
                  className="ir-timeline-tick"
                  data-edge={edge}
                  style={{ left: left + '%' }}
                  aria-hidden
                >
                  {formatSeconds(tick)}s
                </span>
              )
            })}
          </div>
          {tracks.map((track, trackIndex) => {
            const trackClips = clipsByTrack.get(track.id) ?? []
            const startHit =
              wallHit?.kind === 'edge' && wallHit.trackId === track.id && wallHit.edge === 'start'
            const endHit = wallHit?.kind === 'edge' && wallHit.trackId === track.id && wallHit.edge === 'end'
            return (
              <div
                key={track.id}
                className="ir-timeline-row"
                data-last={trackIndex === tracks.length - 1 || undefined}
              >
                <div className="ir-timeline-track-label" title={track.label}>
                  <span className="ir-cut">{track.label}</span>
                </div>
                <div className="ir-timeline-lane">
                  <i
                    ref={(node) => {
                      const key = track.id + ':start'
                      if (node) edgeRefs.current.set(key, node)
                      else edgeRefs.current.delete(key)
                    }}
                    className="ir-timeline-edge"
                    data-edge="start"
                    data-hit={startHit || undefined}
                    aria-hidden
                  />
                  <i
                    ref={(node) => {
                      const key = track.id + ':end'
                      if (node) edgeRefs.current.set(key, node)
                      else edgeRefs.current.delete(key)
                    }}
                    className="ir-timeline-edge"
                    data-edge="end"
                    data-hit={endHit || undefined}
                    aria-hidden
                  />
                  {ticks.map((tick) =>
                    tick > 0 && tick < total ? (
                      <i
                        key={tick}
                        className="ir-timeline-gridline"
                        style={{ left: (tick / total) * 100 + '%' }}
                        aria-hidden
                      />
                    ) : null
                  )}
                  {trackClips.map((clip) => {
                    const start = clamp(clip.start, 0, total)
                    const end = clamp(clip.end, start, total)
                    const leftPct = (start / total) * 100
                    const widthPct = ((end - start) / total) * 100
                    const isDragging = dragging?.id === clip.id
                    const bumped =
                      wallHit?.kind === 'neighbor' && wallHit.clipId === clip.id ? wallHit.edge : undefined
                    return (
                      <div
                        key={clip.id}
                        ref={(node) => {
                          if (node) clipRefs.current.set(clip.id, node)
                          else clipRefs.current.delete(clip.id)
                        }}
                        role="button"
                        tabIndex={disabled ? -1 : 0}
                        className="ir-timeline-clip"
                        data-dragging={isDragging || undefined}
                        data-bumped={bumped}
                        aria-label={describeClip(clip.label, clip.start, clip.end)}
                        aria-describedby={helpId}
                        aria-disabled={disabled || undefined}
                        style={{ left: leftPct + '%', width: widthPct + '%' }}
                        onBlur={() => {
                          kbdWallRef.current = null
                          setWallHit(null)
                        }}
                        onKeyDown={(e) => handleClipKeyDown(e, clip)}
                        onPointerDown={(e) => startClipDrag(e, clip)}
                        onPointerMove={moveClipDrag}
                        onPointerUp={finishClipDrag}
                        onPointerCancel={cancelClipDrag}
                        onLostPointerCapture={finishClipDrag}
                      >
                        <span className="ir-timeline-handle" data-edge="start" aria-hidden />
                        <span className="ir-timeline-clip-label ir-cut">{clip.label}</span>
                        <span className="ir-timeline-handle" data-edge="end" aria-hidden />
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
          <div className="ir-timeline-playhead-layer" aria-hidden>
            <div
              className="ir-timeline-playhead"
              style={{ '--ir-playhead': playhead / total } as CSSProperties}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
