import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { fromPointer } from './press'
import { clamp, holdSelection, useValue, type ValueProps } from './shared'

export interface SplitViewProps extends ValueProps<number> {
  label: string
  start: ReactNode
  end: ReactNode
  orientation?: 'horizontal' | 'vertical'
  min?: number
  max?: number
  collapsible?: boolean
  /** Drop the frame and background, for content that already sits on a panel. */
  plain?: boolean
}

const round = (v: number) => Math.round(v * 100) / 100

function isRtl(element: HTMLElement | null) {
  if (!element) return false
  return element.matches(':dir(rtl)') || getComputedStyle(element).direction === 'rtl'
}

interface DragState {
  pointerId: number
  startCoord: number
  startPct: number
  startOpenPct: number
  trackSize: number
  rtl: boolean
  moved: boolean
  pendingCoord: number | null
  raf: number
}

export function SplitView({
  label,
  start,
  end,
  orientation = 'horizontal',
  min = 15,
  max = 85,
  collapsible = false,
  plain,
  ...valueProps
}: SplitViewProps) {
  const startId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const dividerRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const settleTimerRef = useRef<number | undefined>(undefined)

  const lo = clamp(Number.isFinite(min) ? min : 15, 0, 100)
  const hi = clamp(Number.isFinite(max) ? max : 85, lo, 100)
  const fallback = clamp(50, lo, hi)

  function normalize(next: number) {
    if (!Number.isFinite(next)) return fallback
    if (collapsible && next <= 0) return 0
    return clamp(round(next), lo, hi)
  }

  const resetValue = valueProps.defaultValue !== undefined ? normalize(valueProps.defaultValue) : fallback
  const [raw, setRaw] = useValue<number>(valueProps, resetValue)
  const current = normalize(raw)
  const isVertical = orientation === 'vertical'
  const isCollapsed = Boolean(collapsible && current === 0)

  const lastOpenRef = useRef<number>(current > 0 ? current : resetValue > 0 ? resetValue : fallback)
  const latestPctRef = useRef<number>(current)
  latestPctRef.current = current

  const [pointerActive, setPointerActive] = useState(false)
  const [showShield, setShowShield] = useState(false)
  const [settling, setSettling] = useState(false)

  useEffect(() => {
    if (!dragRef.current && current > 0) {
      lastOpenRef.current = current
    }
  }, [current])

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== undefined) window.clearTimeout(settleTimerRef.current)
      if (dragRef.current?.raf) {
        cancelAnimationFrame(dragRef.current.raf)
        dragRef.current.raf = 0
      }
    }
  }, [])

  function stopSettling() {
    if (settleTimerRef.current !== undefined) {
      window.clearTimeout(settleTimerRef.current)
      settleTimerRef.current = undefined
    }
    if (rootRef.current) delete rootRef.current.dataset.animate
    setSettling(false)
  }

  function animateTo(next: number) {
    if (Object.is(current, next)) return
    if (settleTimerRef.current !== undefined) window.clearTimeout(settleTimerRef.current)
    setSettling(true)
    setRaw(next)
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = undefined
      setSettling(false)
    }, 260)
  }

  function applyDragCoord(drag: DragState, coord: number) {
    const deltaPx = drag.rtl ? drag.startCoord - coord : coord - drag.startCoord
    if (!drag.moved && Math.abs(deltaPx) >= 1) {
      drag.moved = true
      setShowShield(true)
    }

    const rawPct = drag.startPct + (deltaPx / drag.trackSize) * 100
    let next: number
    if (collapsible && lo > 0 && rawPct <= lo * 0.5) {
      next = 0
    } else {
      next = clamp(round(rawPct), lo, hi)
    }
    if (next !== latestPctRef.current) {
      latestPctRef.current = next
      setRaw(next)
    }
  }

  const applyDragCoordRef = useRef(applyDragCoord)
  applyDragCoordRef.current = applyDragCoord

  function finishDrag(pointerId?: number, flush = false) {
    const drag = dragRef.current
    if (!drag) return
    if (pointerId !== undefined && pointerId !== drag.pointerId) return
    if (drag.raf) {
      cancelAnimationFrame(drag.raf)
      drag.raf = 0
    }
    const pendingCoord = flush ? drag.pendingCoord : null
    drag.pendingCoord = null
    dragRef.current = null
    if (pendingCoord !== null) applyDragCoord(drag, pendingCoord)
    if (rootRef.current) delete rootRef.current.dataset.dragging
    if (latestPctRef.current > 0) {
      lastOpenRef.current = latestPctRef.current
    } else if (drag.startOpenPct > 0) {
      lastOpenRef.current = clamp(drag.startOpenPct, lo, hi)
    }
    setPointerActive(false)
    setShowShield(false)
    const divider = dividerRef.current
    if (divider && pointerId !== undefined && divider.hasPointerCapture(pointerId)) {
      divider.releasePointerCapture(pointerId)
    }
  }

  const finishDragRef = useRef(finishDrag)
  finishDragRef.current = finishDrag

  useEffect(() => {
    if (!pointerActive) return
    const onBlur = () => finishDragRef.current(undefined, false)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('blur', onBlur)
    }
  }, [pointerActive])

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const root = rootRef.current
    if (!root) return
    const innerSize = isVertical ? root.clientHeight : root.clientWidth
    const trackSize = innerSize - 1
    if (trackSize <= 0) return

    event.preventDefault()
    stopSettling()
    fromPointer(event.currentTarget)
    holdSelection(event.currentTarget)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic pointer events cannot be captured.
    }
    root.dataset.dragging = 'true'
    setPointerActive(true)

    dragRef.current = {
      pointerId: event.pointerId,
      startCoord: isVertical ? event.clientY : event.clientX,
      startPct: current,
      startOpenPct: current > 0 ? current : lastOpenRef.current,
      trackSize,
      rtl: !isVertical && isRtl(root),
      moved: false,
      pendingCoord: null,
      raf: 0,
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || !event.isPrimary || event.pointerId !== drag.pointerId) return

    drag.pendingCoord = isVertical ? event.clientY : event.clientX
    if (!drag.raf) {
      drag.raf = requestAnimationFrame(() => {
        const active = dragRef.current
        if (!active) return
        active.raf = 0
        const coord = active.pendingCoord
        active.pendingCoord = null
        if (coord !== null) applyDragCoordRef.current(active, coord)
      })
    }
  }

  function onDoubleClick() {
    const target = isCollapsed && resetValue === 0 ? clamp(lastOpenRef.current, lo, hi) : resetValue
    if (target > 0) lastOpenRef.current = target
    animateTo(target)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return

    if (event.key === 'Enter' && collapsible) {
      event.preventDefault()
      if (isCollapsed) {
        const restored = clamp(lastOpenRef.current > 0 ? lastOpenRef.current : fallback, lo, hi)
        animateTo(restored)
      } else {
        lastOpenRef.current = current
        animateTo(0)
      }
      return
    }

    if (event.key === 'Home') {
      event.preventDefault()
      stopSettling()
      if (collapsible) {
        if (current > 0) lastOpenRef.current = current
        setRaw(0)
      } else {
        setRaw(lo)
      }
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      stopSettling()
      lastOpenRef.current = hi
      setRaw(hi)
      return
    }

    const step = event.shiftKey ? 10 : 2
    let delta = 0
    if (isVertical) {
      if (event.key === 'ArrowDown') delta = step
      else if (event.key === 'ArrowUp') delta = -step
    } else {
      const rtl = isRtl(rootRef.current)
      if (event.key === 'ArrowRight') delta = rtl ? -step : step
      else if (event.key === 'ArrowLeft') delta = rtl ? step : -step
    }

    if (delta === 0) return
    event.preventDefault()
    stopSettling()

    if (isCollapsed) {
      if (delta > 0) {
        const opened = clamp(Math.max(lo, delta), lo, hi)
        lastOpenRef.current = opened
        setRaw(opened)
      }
      return
    }

    const next = clamp(round(current + delta), lo, hi)
    lastOpenRef.current = next
    setRaw(next)
  }

  const startBasis = `calc(${current}% - ${(current / 100).toFixed(4)}px)`
  const roundedValue = Math.round(current)

  return (
    <div
      ref={rootRef}
      className="iris ir-split-view"
      data-plain={plain || undefined}
      data-orientation={orientation}
      data-collapsed={isCollapsed ? 'true' : undefined}
      data-dragging={pointerActive ? 'true' : undefined}
      data-animate={settling && !pointerActive ? 'true' : undefined}
    >
      <div
        id={startId}
        className="ir-split-view-pane ir-split-view-start"
        style={{ flexBasis: startBasis }}
        aria-hidden={isCollapsed || undefined}
        inert={isCollapsed || undefined}
      >
        {start}
      </div>

      <div
        ref={dividerRef}
        role="separator"
        tabIndex={0}
        className="ir-split-view-divider"
        aria-label={label}
        aria-orientation={isVertical ? 'horizontal' : 'vertical'}
        aria-valuemin={collapsible ? 0 : Math.round(lo)}
        aria-valuemax={Math.round(hi)}
        aria-valuenow={roundedValue}
        aria-valuetext={isCollapsed ? 'Collapsed, 0%' : `${roundedValue}%`}
        aria-controls={startId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishDrag(e.pointerId, true)}
        onPointerCancel={(e) => finishDrag(e.pointerId, false)}
        onLostPointerCapture={() => finishDrag(undefined, false)}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
      >
        <span className="ir-split-view-grip" aria-hidden="true" />
      </div>

      <div className="ir-split-view-pane ir-split-view-end">{end}</div>

      {showShield && <div className="ir-split-view-shield" data-orientation={orientation} aria-hidden="true" />}
    </div>
  )
}
