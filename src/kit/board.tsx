import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { pressFeedback } from './press'
import { holdSelection, type Tone } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface BoardColumn {
  id: string
  label: string
  limit?: number
  tone?: Tone
}

export interface BoardCard {
  id: string
  column: string
  title: string
  meta?: ReactNode
  icon?: ReactNode
  tone?: Tone
}

export interface BoardProps {
  label: string
  columns: readonly BoardColumn[]
  cards?: readonly BoardCard[]
  defaultCards?: readonly BoardCard[]
  onCardsChange?: (cards: BoardCard[]) => void
  onOpen?: (id: string) => void
  disabled?: boolean
}

interface DropSlot {
  column: string
  index: number
}

interface PointerDragState {
  card: BoardCard
  width: number
  height: number
  originColumn: string
  originIndex: number
  slot: DropSlot
  touch: boolean
  theme?: string
  motion?: string
}

interface KeyboardDragState {
  cardId: string
  originColumn: string
  originIndex: number
  slot: DropSlot
}

interface PendingPointer {
  pointerId: number
  card: BoardCard
  originColumn: string
  originIndex: number
  startX: number
  startY: number
  grabX: number
  grabY: number
  width: number
  height: number
  touch: boolean
  timer: number | null
  active: boolean
  lastX: number
  lastY: number
  dirty: boolean
}

interface CachedColumnGeometry {
  id: string
  left: number
  right: number
  listEl: HTMLOListElement | null
  listTop: number
  listBottom: number
  listHeight: number
  canScrollY: boolean
  maxScrollY: number
  items: { id: string; midY: number }[]
}

interface BoardGeometry {
  trackLeft: number
  trackRight: number
  trackWidth: number
  canScrollX: boolean
  maxScrollX: number
  cacheScrollLeft: number
  columns: CachedColumnGeometry[]
}

const MOUSE_THRESHOLD = 4
const TOUCH_TOLERANCE = 8
const LONG_PRESS_MS = 280
const EDGE_ZONE_X = 44
const EDGE_ZONE_Y = 36
const MAX_SCROLL_PX_PER_SEC = 560

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function cardsInColumn(list: readonly BoardCard[], columnId: string) {
  return list.filter((card) => card.column === columnId)
}

function moveCardToSlot(
  list: readonly BoardCard[],
  cardId: string,
  targetColumn: string,
  targetIndex: number
): BoardCard[] {
  const card = list.find((item) => item.id === cardId)
  if (!card) return list.map((item) => ({ ...item }))
  const rest = list.filter((item) => item.id !== cardId)
  const updated: BoardCard = { ...card, column: targetColumn }
  const colIndices: number[] = []
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].column === targetColumn) colIndices.push(i)
  }
  const clamped = Math.max(0, Math.min(targetIndex, colIndices.length))
  if (colIndices.length === 0) {
    rest.push(updated)
  } else if (clamped >= colIndices.length) {
    rest.splice(colIndices[colIndices.length - 1] + 1, 0, updated)
  } else {
    rest.splice(colIndices[clamped], 0, updated)
  }
  return rest
}

function sameCardOrder(a: readonly BoardCard[], b: readonly BoardCard[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].column !== b[i].column) return false
  }
  return true
}

export function Board({
  label,
  columns = [],
  cards,
  defaultCards,
  onCardsChange,
  onOpen,
  disabled,
}: BoardProps) {
  const baseId = useId()
  const helpId = baseId + '-help'

  const [localCards, setLocalCards] = useState<BoardCard[]>(() =>
    (defaultCards ?? []).map((card) => ({ ...card }))
  )
  const currentCards = cards ?? localCards

  const [pointerDrag, setPointerDrag] = useState<PointerDragState | null>(null)
  const [kbDrag, setKbDrag] = useState<KeyboardDragState | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const rootRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const colRefs = useRef(new Map<string, HTMLElement>())
  const listRefs = useRef(new Map<string, HTMLOListElement>())
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const cardRefs = useRef(new Map<string, HTMLButtonElement>())

  const pendingRef = useRef<PendingPointer | null>(null)
  const pointerDragRef = useRef<PointerDragState | null>(null)
  const kbDragRef = useRef<KeyboardDragState | null>(null)
  const cardsRef = useRef<readonly BoardCard[]>(currentCards)
  const columnsRef = useRef<readonly BoardColumn[]>(columns)
  const onCardsChangeRef = useRef(onCardsChange)
  const cardsPropRef = useRef(cards)

  const prevRectsRef = useRef<Map<string, { left: number; top: number }> | null>(null)
  const animationsRef = useRef(new Map<string, Animation>())
  const pendingFocusIdRef = useRef<string | null>(null)
  const refocusingRef = useRef(false)
  const suppressClickRef = useRef(false)
  const suppressClickTimerRef = useRef<number | null>(null)
  const lastAnnouncementRef = useRef('')
  const rafRef = useRef<number | null>(null)
  const lastFrameRef = useRef<number>(0)
  const geometryRef = useRef<BoardGeometry | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  pointerDragRef.current = pointerDrag
  kbDragRef.current = kbDrag
  cardsRef.current = currentCards
  columnsRef.current = columns
  onCardsChangeRef.current = onCardsChange
  cardsPropRef.current = cards

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  function columnLabel(columnId: string) {
    return columnsRef.current.find((col) => col.id === columnId)?.label ?? columnId
  }

  function commitCards(next: BoardCard[]) {
    if (sameCardOrder(cardsRef.current, next)) return
    if (cardsPropRef.current === undefined) setLocalCards(next)
    onCardsChangeRef.current?.(next)
  }

  function snapshotRects() {
    if (prefersReducedMotion(rootRef.current)) {
      prevRectsRef.current = null
      return
    }
    const map = new Map<string, { left: number; top: number }>()
    for (const [id, el] of itemRefs.current) {
      const rect = el.getBoundingClientRect()
      map.set(id, { left: rect.left, top: rect.top })
    }
    prevRectsRef.current = map
  }

  const displayCards: readonly BoardCard[] = kbDrag
    ? moveCardToSlot(currentCards, kbDrag.cardId, kbDrag.slot.column, kbDrag.slot.index)
    : currentCards

  const layoutSignature =
    displayCards.map((card) => card.id + ':' + card.column).join('|') +
    '|' +
    (pointerDrag ? pointerDrag.card.id + '@' + pointerDrag.slot.column + ':' + pointerDrag.slot.index : '')

  function measureBoardGeometry(draggingId: string): BoardGeometry | null {
    const cols = columnsRef.current
    if (cols.length === 0) return null
    const track = trackRef.current
    const trackRect = track?.getBoundingClientRect()
    const cacheScrollLeft = track?.scrollLeft ?? 0
    const maxScrollX = track ? Math.max(0, track.scrollWidth - track.clientWidth) : 0
    const cachedCols: CachedColumnGeometry[] = []

    for (const col of cols) {
      const colEl = colRefs.current.get(col.id)
      if (!colEl) continue
      const colRect = colEl.getBoundingClientRect()
      const listEl = listRefs.current.get(col.id) ?? null
      const listRect = listEl?.getBoundingClientRect()
      const maxScrollY = listEl ? Math.max(0, listEl.scrollHeight - listEl.clientHeight) : 0
      const others = cardsInColumn(cardsRef.current, col.id).filter((c) => c.id !== draggingId)
      const items: { id: string; midY: number }[] = []
      if (listEl) {
        for (const other of others) {
          const itemEl = itemRefs.current.get(other.id)
          if (!itemEl) continue
          // offsetTop ignores FLIP transform animations so hit-testing never oscillates mid-flight.
          items.push({ id: other.id, midY: itemEl.offsetTop + itemEl.offsetHeight / 2 })
        }
      }
      cachedCols.push({
        id: col.id,
        left: colRect.left,
        right: colRect.right,
        listEl,
        listTop: listRect?.top ?? 0,
        listBottom: listRect?.bottom ?? 0,
        listHeight: listRect?.height ?? 0,
        canScrollY: maxScrollY > 0.5,
        maxScrollY,
        items,
      })
    }

    const geometry: BoardGeometry = {
      trackLeft: trackRect?.left ?? 0,
      trackRight: trackRect?.right ?? 0,
      trackWidth: trackRect?.width ?? 0,
      canScrollX: maxScrollX > 0.5,
      maxScrollX,
      cacheScrollLeft,
      columns: cachedCols,
    }
    geometryRef.current = geometry
    return geometry
  }

  useBeforePaint(() => {
    const prev = prevRectsRef.current
    prevRectsRef.current = null
    if (prev && !prefersReducedMotion(rootRef.current)) {
      // Cancel in-flight transforms first so every item reads its true layout destination.
      for (const id of prev.keys()) {
        const existing = animationsRef.current.get(id)
        if (existing) {
          existing.cancel()
          animationsRef.current.delete(id)
        }
      }
      // Batch layout reads before starting animations to avoid write/read thrashing.
      const moves: { id: string; el: HTMLLIElement; dx: number; dy: number }[] = []
      for (const [id, el] of itemRefs.current) {
        const before = prev.get(id)
        if (!before) continue
        const after = el.getBoundingClientRect()
        const dx = before.left - after.left
        const dy = before.top - after.top
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
        moves.push({ id, el, dx, dy })
      }
      for (const { id, el, dx, dy } of moves) {
        const anim = el.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: 200, easing: 'cubic-bezier(.2,.76,.2,1)' }
        )
        animationsRef.current.set(id, anim)
        anim.onfinish = () => {
          if (animationsRef.current.get(id) === anim) animationsRef.current.delete(id)
        }
        anim.oncancel = () => {
          if (animationsRef.current.get(id) === anim) animationsRef.current.delete(id)
        }
      }
    }
    // Refresh cached item midpoints after a slot move commits so pointermove stays layout-free.
    if (pointerDragRef.current) {
      measureBoardGeometry(pointerDragRef.current.card.id)
    }
  }, [layoutSignature])

  // Always consume pending keyboard focus after commit even when layoutSignature stays identical (e.g. drop in place).
  useBeforePaint(() => {
    const focusId = pendingFocusIdRef.current
    if (!focusId) {
      refocusingRef.current = false
      return
    }
    pendingFocusIdRef.current = null
    const btn = cardRefs.current.get(focusId)
    if (btn) {
      refocusingRef.current = true
      btn.focus({ preventScroll: true })
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    refocusingRef.current = false
  }, [layoutSignature, kbDrag, pointerDrag])

  // Keep ghost positioned immediately on the frame it mounts.
  useBeforePaint(() => {
    const pending = pendingRef.current
    const ghost = ghostRef.current
    if (!pointerDrag || !pending || !ghost) return
    ghost.style.transform = `translate3d(${pending.lastX - pending.grabX}px, ${pending.lastY - pending.grabY}px, 0)`
  }, [pointerDrag?.card.id])

  // Clear active drags if the dragged card or target column disappears externally.
  useEffect(() => {
    if (kbDrag) {
      const hasCard = currentCards.some((card) => card.id === kbDrag.cardId)
      const hasCol = columns.some((col) => col.id === kbDrag.slot.column)
      if (!hasCard || !hasCol) setKbDrag(null)
    }
    if (pointerDrag) {
      const hasCard = currentCards.some((card) => card.id === pointerDrag.card.id)
      const hasCol = columns.some((col) => col.id === pointerDrag.slot.column)
      if (!hasCard || !hasCol) {
        if (cleanupRef.current) {
          cleanupRef.current()
          cleanupRef.current = null
        }
        setPointerDrag(null)
      }
    }
  }, [currentCards, columns, kbDrag, pointerDrag])

  // Cancel active drags if the board becomes disabled or unmounts.
  useEffect(() => {
    if (!disabled) return
    if (cleanupRef.current) {
      cleanupRef.current()
      cleanupRef.current = null
    }
    if (pointerDragRef.current) setPointerDrag(null)
    if (kbDragRef.current) setKbDrag(null)
  }, [disabled])

  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current)
        suppressClickTimerRef.current = null
      }
      for (const anim of animationsRef.current.values()) anim.cancel()
      animationsRef.current.clear()
    }
  }, [])

  function computeHitSlot(clientX: number, clientY: number, draggingId: string): DropSlot | null {
    const geo = geometryRef.current ?? measureBoardGeometry(draggingId)
    if (!geo || geo.columns.length === 0) return null

    const scrollDx = (trackRef.current?.scrollLeft ?? geo.cacheScrollLeft) - geo.cacheScrollLeft
    let targetCol = geo.columns[0]
    let bestDist = Infinity
    for (const col of geo.columns) {
      const left = col.left - scrollDx
      const right = col.right - scrollDx
      if (clientX >= left && clientX <= right) {
        targetCol = col
        bestDist = 0
        break
      }
      const dist = clientX < left ? left - clientX : clientX - right
      if (dist < bestDist) {
        bestDist = dist
        targetCol = col
      }
    }

    if (!targetCol.listEl || targetCol.items.length === 0) {
      return { column: targetCol.id, index: 0 }
    }

    const scrollTop = targetCol.listEl.scrollTop
    let index = targetCol.items.length
    for (let i = 0; i < targetCol.items.length; i++) {
      const centerY = targetCol.listTop - scrollTop + targetCol.items[i].midY
      if (clientY < centerY) {
        index = i
        break
      }
    }
    return { column: targetCol.id, index }
  }

  function updatePointerSlot(clientX: number, clientY: number) {
    const active = pointerDragRef.current
    if (!active) return
    const next = computeHitSlot(clientX, clientY, active.card.id)
    if (!next) return
    if (next.column === active.slot.column && next.index === active.slot.index) return
    snapshotRects()
    setPointerDrag((prev) => (prev ? { ...prev, slot: next } : null))
  }

  function stopDragFrame() {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    lastFrameRef.current = 0
  }

  function scheduleDragFrame() {
    if (rafRef.current !== null) return
    rafRef.current = window.requestAnimationFrame(dragTick)
  }

  function dragTick(now: number) {
    rafRef.current = null
    const pending = pendingRef.current
    const active = pointerDragRef.current
    if (!pending || !pending.active || !active) {
      lastFrameRef.current = 0
      return
    }

    const dt = lastFrameRef.current > 0 ? Math.min(0.05, Math.max(0, (now - lastFrameRef.current) / 1000)) : 1 / 60
    lastFrameRef.current = now

    if (ghostRef.current) {
      ghostRef.current.style.transform = `translate3d(${pending.lastX - pending.grabX}px, ${pending.lastY - pending.grabY}px, 0)`
    }

    const geo = geometryRef.current ?? measureBoardGeometry(active.card.id)
    let keepScrolling = false
    if (geo) {
      const track = trackRef.current
      if (track && geo.canScrollX) {
        const zone = Math.min(EDGE_ZONE_X, geo.trackWidth * 0.24)
        let ratio = 0
        if (pending.lastX < geo.trackLeft + zone) {
          ratio = -Math.min(1, (geo.trackLeft + zone - pending.lastX) / zone)
        } else if (pending.lastX > geo.trackRight - zone) {
          ratio = Math.min(1, (pending.lastX - (geo.trackRight - zone)) / zone)
        }
        if (ratio !== 0) {
          const prev = track.scrollLeft
          track.scrollLeft += Math.sign(ratio) * ratio * ratio * MAX_SCROLL_PX_PER_SEC * dt
          if (track.scrollLeft !== prev) {
            keepScrolling = true
            pending.dirty = true
          }
        }
      }

      const activeCol = geo.columns.find((col) => col.id === active.slot.column)
      if (activeCol?.listEl && activeCol.canScrollY) {
        const zone = Math.min(EDGE_ZONE_Y, activeCol.listHeight * 0.24)
        let ratio = 0
        if (pending.lastY < activeCol.listTop + zone) {
          ratio = -Math.min(1, (activeCol.listTop + zone - pending.lastY) / zone)
        } else if (pending.lastY > activeCol.listBottom - zone) {
          ratio = Math.min(1, (pending.lastY - (activeCol.listBottom - zone)) / zone)
        }
        if (ratio !== 0) {
          const prev = activeCol.listEl.scrollTop
          activeCol.listEl.scrollTop += Math.sign(ratio) * ratio * ratio * MAX_SCROLL_PX_PER_SEC * dt
          if (activeCol.listEl.scrollTop !== prev) {
            keepScrolling = true
            pending.dirty = true
          }
        }
      }
    }

    if (pending.dirty) {
      pending.dirty = false
      updatePointerSlot(pending.lastX, pending.lastY)
    }

    if (keepScrolling) {
      rafRef.current = window.requestAnimationFrame(dragTick)
    } else {
      lastFrameRef.current = 0
    }
  }

  function startPointerTracking(
    e: ReactPointerEvent<HTMLButtonElement>,
    card: BoardCard,
    colId: string,
    index: number
  ) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    if (pendingRef.current) return
    if (kbDragRef.current) setKbDrag(null)

    const rect = e.currentTarget.getBoundingClientRect()
    const touch = e.pointerType === 'touch'
    const pending: PendingPointer = {
      pointerId: e.pointerId,
      card,
      originColumn: colId,
      originIndex: index,
      startX: e.clientX,
      startY: e.clientY,
      grabX: e.clientX - rect.left,
      grabY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      touch,
      timer: null,
      active: false,
      lastX: e.clientX,
      lastY: e.clientY,
      dirty: false,
    }
    pendingRef.current = pending
    holdSelection(e.currentTarget)

    const controller = new AbortController()
    const { signal } = controller

    function teardown() {
      if (pending.timer !== null) {
        window.clearTimeout(pending.timer)
        pending.timer = null
      }
      stopDragFrame()
      geometryRef.current = null
      controller.abort()
      const root = rootRef.current
      if (root && root.hasPointerCapture(pending.pointerId)) {
        try {
          root.releasePointerCapture(pending.pointerId)
        } catch {
          // Capture may already have been released.
        }
      }
      if (pendingRef.current === pending) pendingRef.current = null
      if (cleanupRef.current === teardown) cleanupRef.current = null
    }
    cleanupRef.current = teardown

    function activate() {
      if (pending.active) return
      pending.active = true
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current)
        suppressClickTimerRef.current = null
      }
      suppressClickRef.current = true
      const root = rootRef.current
      if (root) {
        try {
          root.setPointerCapture(pending.pointerId)
        } catch {
          // Pointer may have ended before capture.
        }
      }
      measureBoardGeometry(pending.card.id)
      const theme = root?.closest('[data-theme]')?.getAttribute('data-theme') ?? undefined
      const motion = root?.closest('[data-motion]')?.getAttribute('data-motion') ?? undefined
      const nextDrag: PointerDragState = {
        card: pending.card,
        width: pending.width,
        height: pending.height,
        originColumn: pending.originColumn,
        originIndex: pending.originIndex,
        slot: { column: pending.originColumn, index: pending.originIndex },
        touch: pending.touch,
        theme,
        motion,
      }
      pointerDragRef.current = nextDrag
      setPointerDrag(nextDrag)
      pending.dirty = true
      scheduleDragFrame()
    }

    function cancelDrag(announceReturn: boolean) {
      const active = pointerDragRef.current
      teardown()
      if (!active) return
      snapshotRects()
      pendingFocusIdRef.current = active.card.id
      setPointerDrag(null)
      if (announceReturn) {
        announce(`${active.card.title} returned to ${columnLabel(active.originColumn)}`)
      }
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickTimerRef.current = null
        suppressClickRef.current = false
      }, 0)
    }

    function finishDrag() {
      let active = pointerDragRef.current
      if (active && pending.dirty) {
        pending.dirty = false
        const finalSlot = computeHitSlot(pending.lastX, pending.lastY, active.card.id)
        if (finalSlot) active = { ...active, slot: finalSlot }
      }
      teardown()
      if (!active) return
      const next = moveCardToSlot(
        cardsRef.current,
        active.card.id,
        active.slot.column,
        active.slot.index
      )
      const moved =
        active.slot.column !== active.originColumn || active.slot.index !== active.originIndex
      if (moved) {
        commitCards(next)
        const total = cardsInColumn(next, active.slot.column).length
        announce(
          `${active.card.title} moved to ${columnLabel(active.slot.column)}, position ${active.slot.index + 1} of ${total}`
        )
      }
      setPointerDrag(null)
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickTimerRef.current = null
        suppressClickRef.current = false
      }, 0)
    }

    if (touch) {
      pending.timer = window.setTimeout(() => {
        pending.timer = null
        if (pendingRef.current === pending && !pending.active) activate()
      }, LONG_PRESS_MS)
    }

    window.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== pending.pointerId) return
        pending.lastX = ev.clientX
        pending.lastY = ev.clientY
        if (!pending.active) {
          const dist = Math.hypot(ev.clientX - pending.startX, ev.clientY - pending.startY)
          if (pending.touch) {
            if (dist >= TOUCH_TOLERANCE) teardown()
            return
          }
          if (dist < MOUSE_THRESHOLD) return
          activate()
          return
        }
        pending.dirty = true
        scheduleDragFrame()
      },
      { signal }
    )

    // Prevent browser scrolling once a touch long-press drag is active.
    window.addEventListener(
      'touchmove',
      (ev) => {
        if (pending.touch && pending.active) ev.preventDefault()
      },
      { passive: false, signal }
    )

    window.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId !== pending.pointerId) return
        if (pending.active) finishDrag()
        else teardown()
      },
      { signal }
    )

    window.addEventListener(
      'pointercancel',
      (ev) => {
        if (ev.pointerId !== pending.pointerId) return
        if (pending.active) cancelDrag(true)
        else teardown()
      },
      { signal }
    )

    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key !== 'Escape' || !pending.active) return
        ev.preventDefault()
        ev.stopPropagation()
        cancelDrag(true)
      },
      { capture: true, signal }
    )

    window.addEventListener(
      'blur',
      () => {
        if (pending.active) cancelDrag(true)
        else teardown()
      },
      { signal }
    )
  }

  function handleCardKeyDown(
    e: ReactKeyboardEvent<HTMLButtonElement>,
    card: BoardCard,
    colId: string,
    index: number,
    colTotal: number
  ) {
    if (disabled) return
    const activeKb = kbDragRef.current

    if (e.key === ' ') {
      e.preventDefault()
      if (e.repeat) return
      if (!activeKb) {
        setKbDrag({
          cardId: card.id,
          originColumn: colId,
          originIndex: index,
          slot: { column: colId, index },
        })
        announce(
          `${card.title} picked up from ${columnLabel(colId)}, position ${index + 1} of ${colTotal}. Use arrow keys to move, Space to drop, Escape to cancel.`
        )
        return
      }
      if (activeKb.cardId === card.id) {
        const next = moveCardToSlot(
          cardsRef.current,
          card.id,
          activeKb.slot.column,
          activeKb.slot.index
        )
        const total = cardsInColumn(next, activeKb.slot.column).length
        commitCards(next)
        pendingFocusIdRef.current = card.id
        setKbDrag(null)
        announce(
          `${card.title} dropped in ${columnLabel(activeKb.slot.column)}, position ${activeKb.slot.index + 1} of ${total}`
        )
      }
      return
    }

    if (!activeKb || activeKb.cardId !== card.id) return

    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      const originTotal = cardsInColumn(cardsRef.current, activeKb.originColumn).length
      snapshotRects()
      refocusingRef.current = true
      pendingFocusIdRef.current = card.id
      setKbDrag(null)
      announce(
        `${card.title} returned to ${columnLabel(activeKb.originColumn)}, position ${activeKb.originIndex + 1} of ${originTotal}`
      )
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      return
    }

    if (e.altKey || e.ctrlKey || e.metaKey) return

    const colIdx = columns.findIndex((col) => col.id === activeKb.slot.column)
    if (colIdx < 0) return

    const rtl = e.currentTarget.matches(':dir(rtl)')
    const dir = rtl ? -1 : 1
    let nextSlot: DropSlot | null = null

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (activeKb.slot.index > 0) {
        nextSlot = { column: activeKb.slot.column, index: activeKb.slot.index - 1 }
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (activeKb.slot.index < colTotal - 1) {
        nextSlot = { column: activeKb.slot.column, index: activeKb.slot.index + 1 }
      }
    } else if (e.key === 'Home') {
      e.preventDefault()
      if (activeKb.slot.index !== 0) {
        nextSlot = { column: activeKb.slot.column, index: 0 }
      }
    } else if (e.key === 'End') {
      e.preventDefault()
      if (activeKb.slot.index !== colTotal - 1) {
        nextSlot = { column: activeKb.slot.column, index: colTotal - 1 }
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const step = e.key === 'ArrowRight' ? dir : -dir
      const targetColIdx = colIdx + step
      if (targetColIdx >= 0 && targetColIdx < columns.length) {
        const targetColId = columns[targetColIdx].id
        const existingCount = cardsInColumn(cardsRef.current, targetColId).filter(
          (c) => c.id !== card.id
        ).length
        nextSlot = {
          column: targetColId,
          index: Math.min(activeKb.slot.index, existingCount),
        }
      }
    }

    if (!nextSlot) return

    const preview = moveCardToSlot(cardsRef.current, card.id, nextSlot.column, nextSlot.index)
    const nextTotal = cardsInColumn(preview, nextSlot.column).length
    snapshotRects()
    refocusingRef.current = true
    pendingFocusIdRef.current = card.id
    setKbDrag({ ...activeKb, slot: nextSlot })
    announce(
      `${card.title} moved to ${columnLabel(nextSlot.column)}, position ${nextSlot.index + 1} of ${nextTotal}`
    )
  }

  return (
    <div
      ref={rootRef}
      className="iris ir-board"
      role="region"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-disabled={disabled || undefined}
      data-dragging={pointerDrag ? 'true' : undefined}
      data-touch-dragging={pointerDrag?.touch ? 'true' : undefined}
    >
      <span id={helpId} className="ir-sr">
        {onOpen
          ? 'Press Space to pick up and move with arrow keys, or Enter to open.'
          : 'Press Space to pick up and move with arrow keys.'}
      </span>
      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>

      <div ref={trackRef} className="ir-board-track">
        {columns.map((col) => {
          const titleId = baseId + '-col-' + col.id
          const colCards = cardsInColumn(displayCards, col.id)
          const visibleCards = pointerDrag
            ? colCards.filter((card) => card.id !== pointerDrag.card.id)
            : colCards
          const isDropTarget =
            (pointerDrag !== null && pointerDrag.slot.column === col.id) ||
            (kbDrag !== null && kbDrag.slot.column === col.id)
          const count = pointerDrag
            ? visibleCards.length + (pointerDrag.slot.column === col.id ? 1 : 0)
            : colCards.length
          const overLimit = col.limit !== undefined && count > col.limit
          const countText = col.limit !== undefined ? `${count}/${col.limit}` : String(count)
          const countLabel =
            col.limit !== undefined
              ? `${count} of ${col.limit} cards${overLimit ? ', over limit' : ''}`
              : `${count} ${count === 1 ? 'card' : 'cards'}`

          const renderSlotHere = pointerDrag !== null && pointerDrag.slot.column === col.id
          const slotIndex = renderSlotHere ? pointerDrag.slot.index : -1

          const items: ReactNode[] = []
          for (let i = 0; i <= visibleCards.length; i++) {
            if (renderSlotHere && i === slotIndex) {
              items.push(
                <li
                  key="__slot__"
                  className="ir-board-slot"
                  aria-hidden="true"
                  style={{ height: pointerDrag.height }}
                />
              )
            }
            const card = visibleCards[i]
            if (!card) continue
            const isKbLifted = kbDrag?.cardId === card.id
            items.push(
              <li
                key={card.id}
                ref={(el) => {
                  if (el) itemRefs.current.set(card.id, el)
                  else itemRefs.current.delete(card.id)
                }}
                className="ir-board-item"
              >
                <button
                  type="button"
                  ref={(el) => {
                    if (el) cardRefs.current.set(card.id, el)
                    else cardRefs.current.delete(card.id)
                  }}
                  className="ir-board-card"
                  disabled={disabled}
                  aria-describedby={helpId}
                  data-lifted={isKbLifted || undefined}
                  {...pressFeedback}
                  onPointerDown={(e) => startPointerTracking(e, card, col.id, i)}
                  onKeyDown={(e) => handleCardKeyDown(e, card, col.id, i, visibleCards.length)}
                  onClick={() => {
                    if (disabled || suppressClickRef.current || kbDragRef.current) return
                    onOpen?.(card.id)
                  }}
                  onBlur={() => {
                    if (refocusingRef.current) return
                    const activeKb = kbDragRef.current
                    if (!activeKb || activeKb.cardId !== card.id) return
                    snapshotRects()
                    setKbDrag(null)
                    announce(`${card.title} returned to ${columnLabel(activeKb.originColumn)}`)
                  }}
                >
                  <span className="ir-board-card-body ir-contact">
                    <span className="ir-board-card-head">
                      {card.icon ? (
                        <span
                          className={card.tone ? 'ir-board-card-icon ir-tone' : 'ir-board-card-icon'}
                          data-tone={card.tone}
                          aria-hidden="true"
                        >
                          {card.icon}
                        </span>
                      ) : card.tone ? (
                        <span
                          className="ir-board-card-mark ir-tone"
                          data-tone={card.tone}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="ir-board-card-title">{card.title}</span>
                    </span>
                    {card.meta !== undefined && card.meta !== null && (
                      <span className="ir-board-card-meta">{card.meta}</span>
                    )}
                  </span>
                </button>
              </li>
            )
          }

          return (
            <section
              key={col.id}
              ref={(el) => {
                if (el) colRefs.current.set(col.id, el)
                else colRefs.current.delete(col.id)
              }}
              className="ir-board-col"
              aria-labelledby={titleId}
              data-drop-target={isDropTarget || undefined}
            >
              <div className="ir-board-head">
                <span className="ir-board-label">
                  {col.tone && (
                    <span
                      className="ir-board-col-mark ir-tone"
                      data-tone={col.tone}
                      aria-hidden="true"
                    />
                  )}
                  <span id={titleId} className="ir-board-title ir-cut">
                    {col.label}
                  </span>
                </span>
                <span
                  className="ir-board-count"
                  aria-label={countLabel}
                  data-over-limit={overLimit || undefined}
                >
                  {countText}
                </span>
              </div>
              <ol
                ref={(el) => {
                  if (el) listRefs.current.set(col.id, el)
                  else listRefs.current.delete(col.id)
                }}
                className="ir-board-list"
                aria-labelledby={titleId}
              >
                {items.length > 0 ? items : <li className="ir-board-empty" aria-hidden="true">Empty</li>}
              </ol>
            </section>
          )
        })}
      </div>

      {pointerDrag &&
        createPortal(
          <div
            ref={ghostRef}
            className="iris ir-board-ghost"
            data-theme={pointerDrag.theme}
            data-motion={pointerDrag.motion}
            aria-hidden="true"
            style={{ width: pointerDrag.width, height: pointerDrag.height }}
          >
            <div className="ir-board-ghost-card">
              <span className="ir-board-card-body">
                <span className="ir-board-card-head">
                  {pointerDrag.card.icon ? (
                    <span
                      className={
                        pointerDrag.card.tone ? 'ir-board-card-icon ir-tone' : 'ir-board-card-icon'
                      }
                      data-tone={pointerDrag.card.tone}
                    >
                      {pointerDrag.card.icon}
                    </span>
                  ) : pointerDrag.card.tone ? (
                    <span className="ir-board-card-mark ir-tone" data-tone={pointerDrag.card.tone} />
                  ) : null}
                  <span className="ir-board-card-title">{pointerDrag.card.title}</span>
                </span>
                {pointerDrag.card.meta !== undefined && pointerDrag.card.meta !== null && (
                  <span className="ir-board-card-meta">{pointerDrag.card.meta}</span>
                )}
              </span>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
