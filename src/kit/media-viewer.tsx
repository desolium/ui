import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import * as D from 'radix-ui/dialog'
import Check from 'lucide-react/icons/check'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Download from 'lucide-react/icons/download'
import ImageOff from 'lucide-react/icons/image-off'
import Maximize2 from 'lucide-react/icons/maximize-2'
import X from 'lucide-react/icons/x'
import ZoomIn from 'lucide-react/icons/zoom-in'
import ZoomOut from 'lucide-react/icons/zoom-out'
import { pressFeedback } from './press'
import { ActionKey, clamp, holdSelection } from './shared'

function readScopedAttr(el: Element | null | undefined, attr: string) {
  if (!el) return null
  const host = el.closest(`[${attr}]`)
  const doc = el.ownerDocument
  if (!host || host === doc.documentElement || host === doc.body) return null
  return host.getAttribute(attr)
}

function applyScopedContext(target: HTMLElement | null, source: Element | null | undefined) {
  if (!target) return
  const theme = readScopedAttr(source, 'data-theme')
  const motion = readScopedAttr(source, 'data-motion')
  if (theme) target.setAttribute('data-theme', theme)
  else target.removeAttribute('data-theme')
  if (motion) target.setAttribute('data-motion', motion)
  else target.removeAttribute('data-motion')
}

export interface MediaViewerItem {
  id: string
  src: string
  alt: string
  caption?: string
  thumbnail?: string
  /** File name for a download. Defaults to the name in the address, then the description. */
  fileName?: string
}

export interface MediaViewerProps {
  label: string
  items: readonly MediaViewerItem[]
  index?: number
  defaultIndex?: number
  onIndexChange?: (index: number) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  download?: boolean
  onDownload?: (item: MediaViewerItem) => void
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

interface ViewState {
  zoom: number
  tx: number
  ty: number
  smooth: boolean
}

interface ViewerMetrics {
  cx: number
  cy: number
  clientWidth: number
  clientHeight: number
  imgW: number
  imgH: number
}

const MIN_ZOOM = 1
const MAX_ZOOM = 5
const ZOOM_STEP = 0.5
const DOUBLE_CLICK_ZOOM = 2.5
const INITIAL_VIEW: ViewState = { zoom: 1, tx: 0, ty: 0, smooth: false }

function clampIndex(value: number, length: number) {
  if (length <= 0 || !Number.isFinite(value)) return 0
  return clamp(Math.trunc(value), 0, length - 1)
}

const TYPE_EXTENSIONS: Record<string, string> = { 'svg+xml': 'svg', jpeg: 'jpg', 'x-icon': 'ico' }

function downloadName(item: MediaViewerItem) {
  if (item.fileName) return item.fileName
  const inline = /^data:image\/([a-z0-9.+-]+)/i.exec(item.src)
  if (!inline) {
    const last = item.src.split(/[?#]/)[0].split('/').pop()
    if (last && last.includes('.')) {
      try {
        return decodeURIComponent(last)
      } catch {
        return last
      }
    }
  }
  const type = inline?.[1].toLowerCase()
  const base = item.alt.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
  return (base || 'image') + (type ? '.' + (TYPE_EXTENSIONS[type] ?? type) : '')
}

function roundZoom(z: number) {
  return Math.round(z * 1000) / 1000
}

function capturePointer(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // Synthetic or already-ended pointers cannot be captured.
  }
}

export function MediaViewer({
  label,
  items = [],
  index,
  defaultIndex = 0,
  onIndexChange,
  open,
  defaultOpen = false,
  onOpenChange,
  download = true,
  onDownload,
}: MediaViewerProps) {
  const [savedId, setSavedId] = useState<string | null>(null)
  const [localIndex, setLocalIndex] = useState(defaultIndex)
  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const [view, setView] = useState<ViewState>(INITIAL_VIEW)
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const [dragging, setDragging] = useState(false)
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null)

  const count = items.length
  const activeIndex = clampIndex(index ?? localIndex, count)
  const isOpen = Boolean((open ?? localOpen) && count > 0)
  const activeItem = count > 0 ? items[activeIndex] : undefined
  const activeBroken = !activeItem?.src || broken.has(activeItem.src)

  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex

  const viewRef = useRef<ViewState>(view)
  viewRef.current = view

  const rootRef = useRef<HTMLDivElement>(null)
  const thumbRefs = useRef(new Map<string, HTMLButtonElement>())
  const dialogRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const prevRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const zoomInRef = useRef<HTMLButtonElement>(null)
  const zoomOutRef = useRef<HTMLButtonElement>(null)
  const fitRef = useRef<HTMLButtonElement>(null)

  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const panRef = useRef<{
    startX: number
    startY: number
    startTx: number
    startTy: number
    lastX: number
    lastY: number
    moved: boolean
    dirty: boolean
  } | null>(null)
  const pinchRef = useRef<{ dist: number; mx: number; my: number; dirty: boolean } | null>(null)
  const wheelRef = useRef<{ delta: number; x: number; y: number } | null>(null)
  const frameRef = useRef(0)
  const metricsRef = useRef<ViewerMetrics | null>(null)
  const suppressClickRef = useRef(false)
  const downOnBackdropRef = useRef(false)

  const bindViewport = useCallback((node: HTMLDivElement | null) => {
    viewportRef.current = node
    setViewportEl(node)
  }, [])

  const measureMetrics = useCallback((): ViewerMetrics | null => {
    const vp = viewportRef.current
    const img = imgRef.current
    if (!vp || !img) return null
    const rect = vp.getBoundingClientRect()
    const next: ViewerMetrics = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      clientWidth: vp.clientWidth,
      clientHeight: vp.clientHeight,
      imgW: img.offsetWidth,
      imgH: img.offsetHeight,
    }
    metricsRef.current = next
    return next
  }, [])

  const applyDomView = useCallback((next: ViewState) => {
    const img = imgRef.current
    if (!img) return
    if (next.smooth) img.dataset.smooth = 'true'
    else delete img.dataset.smooth
    img.style.transform = `translate3d(${next.tx}px, ${next.ty}px, 0) scale(${next.zoom})`
  }, [])

  const cancelFrame = useCallback(() => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
    }
  }, [])

  useEffect(() => cancelFrame, [cancelFrame])

  const setOpen = useCallback(
    (next: boolean) => {
      if (open === undefined) setLocalOpen(next)
      onOpenChange?.(next)
    },
    [open, onOpenChange]
  )

  const setIndex = useCallback(
    (next: number) => {
      const clamped = clampIndex(next, count)
      if (clamped === activeIndexRef.current) return
      if (index === undefined) setLocalIndex(clamped)
      onIndexChange?.(clamped)
    },
    [count, index, onIndexChange]
  )

  const markBroken = useCallback((src: string) => {
    if (!src) return
    setBroken((prev) => {
      if (prev.has(src)) return prev
      const next = new Set(prev)
      next.add(src)
      return next
    })
  }, [])

  const markLoaded = useCallback((src: string) => {
    if (!src) return
    setBroken((prev) => {
      if (!prev.has(src)) return prev
      const next = new Set(prev)
      next.delete(src)
      return next
    })
  }, [])

  const clampPan = useCallback(
    (tx: number, ty: number, zoom: number, metrics = metricsRef.current ?? measureMetrics()) => {
      if (zoom <= MIN_ZOOM + 0.001 || !metrics) return { tx: 0, ty: 0 }
      const maxX = Math.max(0, (metrics.imgW * zoom - metrics.clientWidth) / 2)
      const maxY = Math.max(0, (metrics.imgH * zoom - metrics.clientHeight) / 2)
      return {
        tx: clamp(tx, -maxX, maxX),
        ty: clamp(ty, -maxY, maxY),
      }
    },
    [measureMetrics]
  )

  const commitView = useCallback(
    (
      nextZoom: number,
      nextTx: number,
      nextTy: number,
      smooth: boolean,
      syncState = true,
      metrics?: ViewerMetrics | null
    ) => {
      const prev = viewRef.current
      const z = roundZoom(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM))
      const snappedZoom = z <= MIN_ZOOM + 0.01 ? MIN_ZOOM : z
      const { tx, ty } = clampPan(nextTx, nextTy, snappedZoom, metrics ?? undefined)
      const next: ViewState = { zoom: snappedZoom, tx, ty, smooth }
      viewRef.current = next
      applyDomView(next)
      if (syncState) {
        if (
          prev.zoom !== next.zoom ||
          prev.tx !== next.tx ||
          prev.ty !== next.ty ||
          prev.smooth !== next.smooth
        ) {
          setView(next)
        }
      } else {
        const prevPct = Math.round(prev.zoom * 100)
        const nextPct = Math.round(next.zoom * 100)
        const prevZoomed = prev.zoom > MIN_ZOOM + 0.01
        const nextZoomed = next.zoom > MIN_ZOOM + 0.01
        const prevAtMax = prev.zoom >= MAX_ZOOM - 0.01
        const nextAtMax = next.zoom >= MAX_ZOOM - 0.01
        if (prevPct !== nextPct || prevZoomed !== nextZoomed || prevAtMax !== nextAtMax) {
          setView(next)
        }
      }
    },
    [applyDomView, clampPan]
  )

  const zoomAt = useCallback(
    (nextZoom: number, clientX: number, clientY: number, smooth: boolean, syncState = true) => {
      const cur = viewRef.current
      const z = roundZoom(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM))
      const metrics = metricsRef.current ?? measureMetrics()
      if (!metrics || z <= MIN_ZOOM + 0.01) {
        commitView(MIN_ZOOM, 0, 0, smooth, syncState, metrics)
        return
      }
      const ratio = z / cur.zoom
      const nextTx = (clientX - metrics.cx) * (1 - ratio) + cur.tx * ratio
      const nextTy = (clientY - metrics.cy) * (1 - ratio) + cur.ty * ratio
      commitView(z, nextTx, nextTy, smooth, syncState, metrics)
    },
    [commitView, measureMetrics]
  )

  const flushContinuous = useCallback(() => {
    frameRef.current = 0
    const wheel = wheelRef.current
    if (wheel) {
      wheelRef.current = null
      const next = viewRef.current.zoom * Math.exp(-wheel.delta)
      zoomAt(next, wheel.x, wheel.y, false, false)
    }

    const pinch = pinchRef.current
    if (pointersRef.current.size === 2 && pinch?.dirty) {
      pinch.dirty = false
      const [a, b] = Array.from(pointersRef.current.values())
      const dist = Math.hypot(b.x - a.x, b.y - a.y)
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      if (pinch.dist > 0 && dist > 0) {
        const cur = viewRef.current
        const movedTx = cur.tx + (mx - pinch.mx)
        const movedTy = cur.ty + (my - pinch.my)
        viewRef.current = { ...cur, tx: movedTx, ty: movedTy }
        zoomAt(cur.zoom * (dist / pinch.dist), mx, my, false, false)
      }
      pinch.dist = dist
      pinch.mx = mx
      pinch.my = my
      return
    }

    const pan = panRef.current
    if (pointersRef.current.size === 1 && pan?.dirty && viewRef.current.zoom > MIN_ZOOM) {
      pan.dirty = false
      const dx = pan.lastX - pan.startX
      const dy = pan.lastY - pan.startY
      commitView(viewRef.current.zoom, pan.startTx + dx, pan.startTy + dy, false, false)
    }
  }, [commitView, zoomAt])

  const scheduleFrame = useCallback(() => {
    if (!frameRef.current) {
      frameRef.current = requestAnimationFrame(flushContinuous)
    }
  }, [flushContinuous])

  useBeforePaint(() => {
    if (isOpen && !activeBroken) {
      applyDomView({ ...viewRef.current, smooth: viewRef.current.smooth && !dragging })
    }
  }, [isOpen, activeItem?.id, activeBroken, view, dragging, applyDomView])

  const stepZoom = useCallback(
    (direction: 1 | -1) => {
      if (activeBroken) return
      const cur = viewRef.current.zoom
      const stepped =
        direction > 0
          ? Math.floor((cur + 0.001) / ZOOM_STEP) * ZOOM_STEP + ZOOM_STEP
          : Math.ceil((cur - 0.001) / ZOOM_STEP) * ZOOM_STEP - ZOOM_STEP
      const next = clamp(stepped, MIN_ZOOM, MAX_ZOOM)
      const doc = dialogRef.current?.ownerDocument
      const focused = doc?.activeElement
      const disablingIn = direction > 0 && next >= MAX_ZOOM - 0.01 && focused === zoomInRef.current
      const disablingOut = direction < 0 && next <= MIN_ZOOM + 0.01 && focused === zoomOutRef.current
      const apply = () => {
        const metrics = measureMetrics()
        if (metrics) {
          zoomAt(next, metrics.cx, metrics.cy, true)
        } else {
          commitView(next, 0, 0, true)
        }
      }
      if (disablingIn || disablingOut) {
        flushSync(apply)
        ;(disablingIn ? zoomOutRef.current : zoomInRef.current)?.focus({ preventScroll: true })
      } else {
        apply()
      }
    },
    [activeBroken, commitView, zoomAt]
  )

  const fit = useCallback(() => {
    const doc = dialogRef.current?.ownerDocument
    const focused = doc?.activeElement
    const movingFocus = focused === fitRef.current || focused === zoomOutRef.current
    if (movingFocus) {
      flushSync(() => commitView(MIN_ZOOM, 0, 0, true))
      ;(zoomInRef.current && !zoomInRef.current.disabled
        ? zoomInRef.current
        : closeRef.current
      )?.focus({ preventScroll: true })
    } else {
      commitView(MIN_ZOOM, 0, 0, true)
    }
  }, [commitView])

  const resetInstant = useCallback(() => {
    cancelFrame()
    wheelRef.current = null
    metricsRef.current = null
    pointersRef.current.clear()
    panRef.current = null
    pinchRef.current = null
    setDragging(false)
    viewRef.current = INITIAL_VIEW
    applyDomView(INITIAL_VIEW)
    setView(INITIAL_VIEW)
  }, [applyDomView, cancelFrame])

  // Reset zoom and pan whenever the displayed image changes, fails to load or the viewer closes.
  useEffect(() => {
    resetInstant()
  }, [activeIndex, isOpen, activeBroken, resetInstant])

  // Preload neighboring full-size images while the viewer is open.
  useEffect(() => {
    if (!isOpen || count < 2) return
    const urls = [items[activeIndex - 1]?.src, items[activeIndex + 1]?.src].filter(
      (url): url is string => Boolean(url)
    )
    const preloaded = urls.map((url) => {
      const img = new Image()
      img.src = url
      return img
    })
    return () => {
      preloaded.length = 0
    }
  }, [isOpen, activeIndex, count, items])

  // Non-passive wheel listener zooms smoothly around the pointer without scrolling the page.
  useEffect(() => {
    if (!isOpen || !viewportEl) return

    function onWheel(event: WheelEvent) {
      if (activeBroken) return
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      if (!delta) return
      if (!metricsRef.current) measureMetrics()
      const sensitivity = event.ctrlKey ? 0.01 : 0.0025
      const scaled = delta * sensitivity
      if (wheelRef.current) {
        wheelRef.current.delta += scaled
        wheelRef.current.x = event.clientX
        wheelRef.current.y = event.clientY
      } else {
        wheelRef.current = { delta: scaled, x: event.clientX, y: event.clientY }
      }
      scheduleFrame()
    }

    viewportEl.addEventListener('wheel', onWheel, { passive: false })
    return () => viewportEl.removeEventListener('wheel', onWheel)
  }, [isOpen, viewportEl, activeBroken, measureMetrics, scheduleFrame])

  // Keep pan offsets inside valid limits if the viewport resizes while zoomed.
  useEffect(() => {
    if (!isOpen || !viewportEl) return
    const observer = new ResizeObserver(() => {
      const metrics = measureMetrics()
      const cur = viewRef.current
      if (cur.zoom > MIN_ZOOM && metrics) {
        commitView(cur.zoom, cur.tx, cur.ty, false, true, metrics)
      }
    })
    observer.observe(viewportEl)
    return () => observer.disconnect()
  }, [isOpen, viewportEl, commitView, measureMetrics])

  // If stepping onto an unavailable image disables the focused zoom or download control,
  // return focus to the close button instead of dropping it to document.body.
  useEffect(() => {
    if (!isOpen || !activeBroken) return
    const doc = dialogRef.current?.ownerDocument
    if (doc && (doc.activeElement === doc.body || !doc.activeElement)) {
      closeRef.current?.focus({ preventScroll: true })
    }
  }, [isOpen, activeBroken, activeIndex])

  function navigateTo(target: number) {
    const clamped = clampIndex(target, count)
    if (clamped === activeIndexRef.current) return
    const doc = dialogRef.current?.ownerDocument
    const focused = doc?.activeElement
    const disablingPrev = clamped === 0 && focused === prevRef.current
    const disablingNext = clamped === count - 1 && focused === nextRef.current
    if (disablingPrev || disablingNext) {
      flushSync(() => setIndex(clamped))
      const fallback = disablingPrev ? nextRef.current : prevRef.current
      ;(fallback && !fallback.disabled ? fallback : closeRef.current)?.focus({ preventScroll: true })
    } else {
      setIndex(clamped)
    }
  }

  function navigateBy(delta: 1 | -1) {
    navigateTo(activeIndexRef.current + delta)
  }

  const saved = savedId !== null && savedId === activeItem?.id
  useEffect(() => {
    if (savedId === null) return
    const timer = window.setTimeout(() => setSavedId(null), 1400)
    return () => window.clearTimeout(timer)
  }, [savedId])

  function save(item: MediaViewerItem) {
    if (onDownload) {
      onDownload(item)
    } else {
      // A browser opens an image from another origin in a tab instead of saving it.
      const link = document.createElement('a')
      link.href = item.src
      link.download = downloadName(item)
      link.target = '_blank'
      link.rel = 'noreferrer'
      link.click()
    }
    setSavedId(item.id)
  }

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target
    if (target instanceof HTMLElement && target.matches('input, textarea, select')) return

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const rtl = event.currentTarget.matches(':dir(rtl)')
      const delta: 1 | -1 = (event.key === 'ArrowRight') !== rtl ? 1 : -1
      event.preventDefault()
      navigateBy(delta)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      navigateTo(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      navigateTo(count - 1)
      return
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      stepZoom(1)
      return
    }
    if (event.key === '-' || event.key === '_' || event.key === '\u2212') {
      event.preventDefault()
      stepZoom(-1)
      return
    }
    if (event.key === '0') {
      event.preventDefault()
      fit()
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    downOnBackdropRef.current = event.target === viewportRef.current
    if (activeBroken) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const vp = event.currentTarget
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointersRef.current.size === 2) {
      measureMetrics()
      capturePointer(vp, event.pointerId)
      const [a, b] = Array.from(pointersRef.current.values())
      pinchRef.current = {
        dist: Math.hypot(b.x - a.x, b.y - a.y),
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        dirty: false,
      }
      panRef.current = null
      setDragging(true)
      return
    }

    if (pointersRef.current.size === 1 && viewRef.current.zoom > MIN_ZOOM) {
      measureMetrics()
      if (imgRef.current) delete imgRef.current.dataset.smooth
      capturePointer(vp, event.pointerId)
      holdSelection(vp)
      panRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        startTx: viewRef.current.tx,
        startTy: viewRef.current.ty,
        lastX: event.clientX,
        lastY: event.clientY,
        moved: false,
        dirty: false,
      }
      setDragging(true)
    } else if (event.pointerType !== 'mouse') {
      capturePointer(vp, event.pointerId)
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(event.pointerId)) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointersRef.current.size === 2 && pinchRef.current) {
      pinchRef.current.dirty = true
      suppressClickRef.current = true
      scheduleFrame()
      return
    }

    const pan = panRef.current
    if (pointersRef.current.size === 1 && pan && viewRef.current.zoom > MIN_ZOOM) {
      pan.lastX = event.clientX
      pan.lastY = event.clientY
      if (!pan.moved && Math.hypot(event.clientX - pan.startX, event.clientY - pan.startY) > 3) {
        pan.moved = true
        suppressClickRef.current = true
      }
      pan.dirty = true
      scheduleFrame()
    }
  }

  function endPointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (frameRef.current) {
      cancelFrame()
      flushContinuous()
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    pointersRef.current.delete(event.pointerId)

    if (pointersRef.current.size < 2) {
      pinchRef.current = null
    }
    if (pointersRef.current.size === 1 && viewRef.current.zoom > MIN_ZOOM) {
      const [remaining] = Array.from(pointersRef.current.values())
      panRef.current = {
        startX: remaining.x,
        startY: remaining.y,
        startTx: viewRef.current.tx,
        startTy: viewRef.current.ty,
        lastX: remaining.x,
        lastY: remaining.y,
        moved: true,
        dirty: false,
      }
      setDragging(true)
    } else {
      panRef.current = null
      setDragging(false)
      setView(viewRef.current)
    }
  }

  function handleDoubleClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (activeBroken) return
    if (event.target !== imgRef.current && event.target !== viewportRef.current) return
    if (viewRef.current.zoom > MIN_ZOOM + 0.01) {
      fit()
    } else {
      measureMetrics()
      zoomAt(DOUBLE_CLICK_ZOOM, event.clientX, event.clientY, true)
    }
  }

  function handleViewportClick(event: ReactMouseEvent<HTMLDivElement>) {
    const startedOnBackdrop = downOnBackdropRef.current
    downOnBackdropRef.current = false
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if (startedOnBackdrop && event.target === viewportRef.current && viewRef.current.zoom <= MIN_ZOOM + 0.01) {
      setOpen(false)
    }
  }

  if (!count) return null

  const atFirst = activeIndex <= 0
  const atLast = activeIndex >= count - 1
  const zoomed = view.zoom > MIN_ZOOM + 0.01
  const zoomPercent = Math.round(view.zoom * 100) + '%'

  return (
    <div ref={rootRef} className="iris ir-media-viewer" role="group" aria-label={label}>
      <div className="ir-media-viewer-strip">
        {items.map((item, i) => {
          const thumbSrc = item.thumbnail ?? item.src
          const thumbBroken = !thumbSrc || broken.has(thumbSrc)
          return (
            <button
              key={item.id}
              ref={(node) => {
                if (node) thumbRefs.current.set(item.id, node)
                else thumbRefs.current.delete(item.id)
              }}
              type="button"
              {...pressFeedback}
              className="ir-media-viewer-thumb"
              data-current={i === activeIndex || undefined}
              aria-label={item.alt ? `Open ${item.alt}` : `Open image ${i + 1} of ${count}`}
              onClick={() => {
                if (index === undefined) setLocalIndex(i)
                if (i !== activeIndex) onIndexChange?.(i)
                setOpen(true)
              }}
            >
              <span className="ir-contact ir-media-viewer-thumb-face">
                {thumbBroken ? (
                  <span className="ir-media-viewer-thumb-fallback">
                    <ImageOff size={15} aria-hidden />
                    <span>{item.alt || 'Image unavailable'}</span>
                  </span>
                ) : (
                  <img
                    src={thumbSrc}
                    alt={item.alt}
                    draggable={false}
                    onError={() => markBroken(thumbSrc)}
                    onLoad={() => markLoaded(thumbSrc)}
                  />
                )}
              </span>
            </button>
          )
        })}
      </div>

      <D.Root open={isOpen} onOpenChange={setOpen}>
        <D.Portal>
          <D.Overlay
            ref={(node) => {
              applyScopedContext(node, rootRef.current)
            }}
            className="iris ir-media-viewer-backdrop"
          />
          <D.Content
            ref={(node) => {
              dialogRef.current = node
              applyScopedContext(node, rootRef.current)
            }}
            className="iris ir-media-viewer-dialog"
            onKeyDown={handleDialogKeyDown}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              closeRef.current?.focus({ preventScroll: true })
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const doc = dialogRef.current?.ownerDocument ?? document
              const current = doc.activeElement
              if (current && current !== doc.body && !dialogRef.current?.contains(current)) return
              const lastItem = items[activeIndexRef.current]
              const thumb = lastItem ? thumbRefs.current.get(lastItem.id) : undefined
              if (thumb && thumb.isConnected) {
                thumb.focus({ preventScroll: true })
                thumb.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              }
            }}
          >
            <D.Title className="ir-sr">
              {activeItem ? `${label}: ${activeItem.alt}` : label}
            </D.Title>
            <D.Description className="ir-sr">
              {activeItem
                ? `Image ${activeIndex + 1} of ${count}${activeItem.caption ? `. ${activeItem.caption}` : ''}`
                : label}
            </D.Description>

            <div className="ir-media-viewer-bar">
              <span className="ir-value ir-media-viewer-count" aria-live="polite">
                {activeIndex + 1} of {count}
              </span>
              <div className="ir-media-viewer-controls">
                <ActionKey
                  ref={zoomOutRef}
                  aria-label="Zoom out"
                  disabled={activeBroken || !zoomed}
                  onClick={() => stepZoom(-1)}
                >
                  <ZoomOut size={15} aria-hidden />
                </ActionKey>
                <span className="ir-value ir-media-viewer-zoom-readout" aria-live="polite">
                  {zoomPercent}
                </span>
                <ActionKey
                  ref={zoomInRef}
                  aria-label="Zoom in"
                  disabled={activeBroken || view.zoom >= MAX_ZOOM - 0.01}
                  onClick={() => stepZoom(1)}
                >
                  <ZoomIn size={15} aria-hidden />
                </ActionKey>
                <ActionKey
                  ref={fitRef}
                  className="ir-media-viewer-fit"
                  aria-label="Fit to view"
                  title="Fit to view"
                  disabled={activeBroken || (!zoomed && view.tx === 0 && view.ty === 0)}
                  onClick={fit}
                >
                  <Maximize2 size={14} aria-hidden />
                  <span className="ir-media-viewer-fit-label">Fit</span>
                </ActionKey>
                <span className="ir-media-viewer-divider" aria-hidden />
                {download && activeItem && (
                  <ActionKey
                    aria-label="Download image"
                    title="Download image"
                    disabled={activeBroken}
                    onClick={() => save(activeItem)}
                  >
                    <span key={saved ? 'saved' : 'download'} className={saved ? 'ir-change' : undefined}>
                      {saved ? <Check size={15} aria-hidden /> : <Download size={15} aria-hidden />}
                    </span>
                  </ActionKey>
                )}
                <D.Close asChild>
                  <ActionKey ref={closeRef} aria-label="Close viewer">
                    <X size={16} aria-hidden />
                  </ActionKey>
                </D.Close>
              </div>
            </div>

            <div className="ir-media-viewer-stage">
              {count > 1 && (
                <ActionKey
                  ref={prevRef}
                  className="ir-media-viewer-nav ir-media-viewer-prev"
                  aria-label="Previous image"
                  disabled={atFirst}
                  onClick={() => navigateBy(-1)}
                >
                  <ChevronLeft size={18} aria-hidden />
                </ActionKey>
              )}

              <div
                ref={bindViewport}
                className="ir-media-viewer-viewport"
                data-zoomed={zoomed || undefined}
                data-dragging={dragging || undefined}
                data-broken={activeBroken || undefined}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endPointer}
                onPointerCancel={endPointer}
                onLostPointerCapture={endPointer}
                onDoubleClick={handleDoubleClick}
                onClick={handleViewportClick}
              >
                {activeItem && !activeBroken ? (
                  <img
                    ref={imgRef}
                    key={activeItem.id}
                    className="ir-media-viewer-image"
                    src={activeItem.src}
                    alt={activeItem.alt}
                    draggable={false}
                    onError={() => markBroken(activeItem.src)}
                    onLoad={() => {
                      markLoaded(activeItem.src)
                      measureMetrics()
                    }}
                  />
                ) : (
                  <div
                    className="ir-media-viewer-broken"
                    role="img"
                    aria-label={activeItem?.alt || 'Image unavailable'}
                  >
                    <ImageOff size={24} aria-hidden />
                    {activeItem?.alt && <p className="ir-media-viewer-broken-alt">{activeItem.alt}</p>}
                    <p className="ir-media-viewer-broken-note">Image unavailable</p>
                  </div>
                )}
              </div>

              {count > 1 && (
                <ActionKey
                  ref={nextRef}
                  className="ir-media-viewer-nav ir-media-viewer-next"
                  aria-label="Next image"
                  disabled={atLast}
                  onClick={() => navigateBy(1)}
                >
                  <ChevronRight size={18} aria-hidden />
                </ActionKey>
              )}
            </div>

            <p className="ir-media-viewer-caption">{activeItem?.caption ?? ''}</p>
          </D.Content>
        </D.Portal>
      </D.Root>
    </div>
  )
}
