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
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'

export type HistogramChannel = 'rgb' | 'luminance' | 'red' | 'green' | 'blue'

export interface HistogramLevels {
  /** Input black point, 0–254 (always strictly less than white). */
  black: number
  /** Midtone gamma exponent, 0.10–9.99 (1.00 is neutral). */
  gamma: number
  /** Input white point, 1–255 (always strictly greater than black). */
  white: number
}

export interface HistogramData {
  luminance: readonly number[]
  red?: readonly number[]
  green?: readonly number[]
  blue?: readonly number[]
}

export interface HistogramProps extends ValueProps<HistogramLevels> {
  label: string
  data: HistogramData
  channel?: HistogramChannel
  defaultChannel?: HistogramChannel
  onChannelChange?: (channel: HistogramChannel) => void
  /** Opt-in channel color accents for red, green and blue curves. Monochrome by default. */
  colored?: boolean
  disabled?: boolean
}

type HandleKind = 'black' | 'gamma' | 'white'

const DEFAULT_LEVELS: HistogramLevels = { black: 0, gamma: 1, white: 255 }
const MIN_GAMMA = 0.1
const MAX_GAMMA = 9.99
const VIEW_W = 256
const VIEW_H = 100
const TOP_PAD = 6

const round2 = (n: number) => Math.round(n * 100) / 100
const pct = (n: number) => (n * 100).toFixed(3) + '%'

function normalizeLevels(raw: HistogramLevels | undefined): HistogramLevels {
  const b = Math.round(clamp(Number.isFinite(raw?.black) ? raw!.black : 0, 0, 254))
  const w = Math.round(clamp(Number.isFinite(raw?.white) ? raw!.white : 255, b + 1, 255))
  const g = round2(clamp(Number.isFinite(raw?.gamma) ? raw!.gamma : 1, MIN_GAMMA, MAX_GAMMA))
  return { black: b, gamma: g, white: w }
}

/** Map gamma (0.10..9.99) to normalized visual position (0..1) along the black..white interior. */
function gammaToUnit(gamma: number) {
  return clamp(0.5 - Math.log10(clamp(gamma, MIN_GAMMA, MAX_GAMMA)) / 2, 0, 1)
}

/** Map normalized interior position (0..1) back to gamma (0.10..9.99). */
function unitToGamma(unit: number) {
  return round2(clamp(10 ** ((0.5 - clamp(unit, 0, 1)) * 2), MIN_GAMMA, MAX_GAMMA))
}

function midtoneFraction(levels: HistogramLevels) {
  const bPos = levels.black / 255
  const wPos = levels.white / 255
  const t = gammaToUnit(levels.gamma)
  return bPos + (0.04 + 0.92 * t) * (wPos - bPos)
}

function buildPaths(bins: readonly number[], maxVal: number): { line: string; area: string } {
  const n = bins.length
  if (!n || !(maxVal > 0)) return { line: '', area: '' }

  const pts: [number, number][] = []
  if (n > VIEW_W) {
    // Downsample high-resolution bin arrays to match SVG pixel width while preserving spikes.
    const buckets = VIEW_W
    const denom = buckets - 1
    for (let b = 0; b < buckets; b++) {
      const start = Math.floor((b * n) / buckets)
      const end = Math.max(start + 1, Math.floor(((b + 1) * n) / buckets))
      let peak = 0
      for (let i = start; i < end; i++) {
        const raw = bins[i]
        if (Number.isFinite(raw) && raw > peak) peak = raw
      }
      const v = clamp(peak / maxVal, 0, 1)
      const x = (b / denom) * VIEW_W
      const y = VIEW_H - v * (VIEW_H - TOP_PAD)
      pts.push([Number(x.toFixed(2)), Number(y.toFixed(2))])
    }
  } else {
    const denom = Math.max(1, n - 1)
    for (let i = 0; i < n; i++) {
      const raw = bins[i]
      const v = Number.isFinite(raw) && raw > 0 ? clamp(raw / maxVal, 0, 1) : 0
      const x = n === 1 ? VIEW_W / 2 : (i / denom) * VIEW_W
      const y = VIEW_H - v * (VIEW_H - TOP_PAD)
      pts.push([Number(x.toFixed(2)), Number(y.toFixed(2))])
    }
  }

  if (pts.length === 1) {
    const [x, y] = pts[0]
    return {
      line: `M0 ${y} L${VIEW_W} ${y}`,
      area: `M0 ${VIEW_H} L0 ${y} L${x} ${y} L${VIEW_W} ${y} L${VIEW_W} ${VIEW_H} Z`,
    }
  }

  let line = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const mx = Number(((x0 + x1) / 2).toFixed(2))
    const my = Number(((y0 + y1) / 2).toFixed(2))
    line += ` Q${x0} ${y0} ${mx} ${my}`
  }
  const last = pts[pts.length - 1]
  line += ` L${last[0]} ${last[1]}`

  const area = `${line} L${VIEW_W} ${VIEW_H} L0 ${VIEW_H} Z`
  return { line, area }
}

interface PrefixBins {
  prefix: Float64Array
  n: number
  total: number
}

function buildPrefixBins(bins: readonly number[]): PrefixBins {
  const n = bins.length
  const prefix = new Float64Array(n + 1)
  let total = 0
  for (let i = 0; i < n; i++) {
    const raw = bins[i]
    if (Number.isFinite(raw) && raw > 0) total += raw
    prefix[i + 1] = total
  }
  return { prefix, n, total }
}

function computeClipping(sums: PrefixBins, black: number, white: number) {
  const { prefix, n, total } = sums
  if (!n || !(total > 0)) return { shadows: 0, highlights: 0 }
  const denom = Math.max(1, n - 1)

  let maxShadowI = Math.min(n - 1, Math.floor(((black + 0.001) * denom) / 255))
  while (maxShadowI + 1 < n && ((maxShadowI + 1) / denom) * 255 <= black + 0.001) maxShadowI++
  while (maxShadowI >= 0 && (maxShadowI / denom) * 255 > black + 0.001) maxShadowI--
  const shadowSum = maxShadowI >= 0 ? prefix[maxShadowI + 1] : 0

  let minHighlightI = Math.max(0, Math.ceil(((white - 0.001) * denom) / 255))
  while (minHighlightI > 0 && ((minHighlightI - 1) / denom) * 255 >= white - 0.001) minHighlightI--
  while (minHighlightI < n && (minHighlightI / denom) * 255 < white - 0.001) minHighlightI++
  const highlightSum = minHighlightI < n ? total - prefix[minHighlightI] : 0

  return {
    shadows: (shadowSum / total) * 100,
    highlights: (highlightSum / total) * 100,
  }
}

interface CurvePath {
  key: 'luminance' | 'red' | 'green' | 'blue'
  line: string
  area: string
}

const HistogramStaticCurves = memo(function HistogramStaticCurves({
  paths,
}: {
  paths: readonly CurvePath[]
}) {
  return (
    <>
      <line x1="64" y1="0" x2="64" y2={VIEW_H} className="ir-histogram-grid" vectorEffect="non-scaling-stroke" />
      <line x1="128" y1="0" x2="128" y2={VIEW_H} className="ir-histogram-grid" vectorEffect="non-scaling-stroke" />
      <line x1="192" y1="0" x2="192" y2={VIEW_H} className="ir-histogram-grid" vectorEffect="non-scaling-stroke" />
      {paths.map(({ key, line, area }) =>
        line ? (
          <g key={key} className="ir-histogram-series" data-series={key}>
            <path d={area} className="ir-histogram-area" />
            <path d={line} className="ir-histogram-stroke" fill="none" vectorEffect="non-scaling-stroke" />
          </g>
        ) : null
      )}
    </>
  )
})

function maxBin(arrays: readonly (readonly number[] | undefined)[]) {
  let peak = 0
  for (const arr of arrays) {
    if (!arr) continue
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i]
      if (Number.isFinite(v) && v > peak) peak = v
    }
  }
  return peak
}

const CHANNEL_META: Record<HistogramChannel, { short: string; full: string }> = {
  rgb: { short: 'RGB', full: 'RGB composite' },
  luminance: { short: 'Luma', full: 'Luminance' },
  red: { short: 'R', full: 'Red channel' },
  green: { short: 'G', full: 'Green channel' },
  blue: { short: 'B', full: 'Blue channel' },
}

export function Histogram({
  label,
  data,
  channel,
  defaultChannel,
  onChannelChange,
  colored = false,
  disabled,
  ...props
}: HistogramProps) {
  const [rawLevels, setLevels] = useValue<HistogramLevels>(props, DEFAULT_LEVELS)
  const levels = normalizeLevels(rawLevels)

  const hasRgb = Boolean(data.red?.length || data.green?.length || data.blue?.length)
  const availableChannels: HistogramChannel[] = hasRgb
    ? [
        'rgb',
        'luminance',
        ...(data.red?.length ? (['red'] as const) : []),
        ...(data.green?.length ? (['green'] as const) : []),
        ...(data.blue?.length ? (['blue'] as const) : []),
      ]
    : ['luminance']

  const fallbackChannel: HistogramChannel =
    defaultChannel && availableChannels.includes(defaultChannel)
      ? defaultChannel
      : hasRgb
        ? 'rgb'
        : 'luminance'

  const [activeChannel, setChannel] = useValue<HistogramChannel>(
    { value: channel, defaultValue: fallbackChannel, onValueChange: onChannelChange },
    fallbackChannel
  )
  const resolvedChannel = availableChannels.includes(activeChannel) ? activeChannel : availableChannels[0]

  const [draggingHandle, setDraggingHandle] = useState<HandleKind | null>(null)
  const [notice, setNotice] = useState('')

  const railRef = useRef<HTMLDivElement>(null)
  const rampRef = useRef<HTMLDivElement>(null)
  const blackRef = useRef<HTMLButtonElement>(null)
  const gammaRef = useRef<HTMLButtonElement>(null)
  const whiteRef = useRef<HTMLButtonElement>(null)
  const readoutRef = useRef<HTMLDivElement>(null)
  const latestRef = useRef(levels)
  latestRef.current = levels
  const dragHandleRef = useRef<HandleKind | null>(null)
  const dragPointerIdRef = useRef<number | null>(null)
  const railBoxRef = useRef<{ left: number; width: number } | null>(null)
  const pendingClientXRef = useRef<number | null>(null)
  const rafRef = useRef(0)
  const releaseSelectionRef = useRef<(() => void) | null>(null)
  const wallRef = useRef<{ black: -1 | 0 | 1; white: -1 | 0 | 1; gamma: -1 | 0 | 1 }>({
    black: levels.black <= 0 ? -1 : levels.black >= levels.white - 1 ? 1 : 0,
    white: levels.white <= levels.black + 1 ? -1 : levels.white >= 255 ? 1 : 0,
    gamma: levels.gamma >= MAX_GAMMA ? -1 : levels.gamma <= MIN_GAMMA ? 1 : 0,
  })
  const hintId = useId()

  function cancelPendingMove() {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    pendingClientXRef.current = null
  }

  function clearDrag() {
    cancelPendingMove()
    dragHandleRef.current = null
    dragPointerIdRef.current = null
    railBoxRef.current = null
    releaseSelectionRef.current?.()
    releaseSelectionRef.current = null
    setDraggingHandle(null)
  }

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
      releaseSelectionRef.current?.()
    }
  }, [])

  useEffect(() => {
    if (disabled && dragHandleRef.current) clearDrag()
  }, [disabled])

  function answerLimit(direction: -1 | 1, message: string) {
    respond(rampRef.current ?? railRef.current, 'edgeX', direction)
    respond(readoutRef.current, 'pop')
    setNotice(message)
  }

  function clearNotice() {
    setNotice((prev) => (prev ? '' : prev))
  }

  function emit(nextRaw: HistogramLevels) {
    const next = normalizeLevels(nextRaw)
    const cur = latestRef.current
    if (next.black === cur.black && next.gamma === cur.gamma && next.white === cur.white) return
    if (props.value === undefined) latestRef.current = next
    setLevels(next)
  }

  function updateBlack(target: number) {
    const cur = latestRef.current
    const maxAllowed = cur.white - 1
    const clamped = Math.round(clamp(target, 0, maxAllowed))
    if (cur.black > 0 && cur.black < maxAllowed) wallRef.current.black = 0
    emit({ ...cur, black: clamped })
    if (clamped <= 0) {
      if (wallRef.current.black !== -1) {
        wallRef.current.black = -1
        answerLimit(-1, 'Black point reached minimum 0')
      }
    } else if (clamped >= maxAllowed) {
      if (wallRef.current.black !== 1) {
        wallRef.current.black = 1
        answerLimit(1, `Black point reached limit ${maxAllowed}`)
      }
    } else {
      wallRef.current.black = 0
      clearNotice()
    }
  }

  function updateWhite(target: number) {
    const cur = latestRef.current
    const minAllowed = cur.black + 1
    const clamped = Math.round(clamp(target, minAllowed, 255))
    if (cur.white > minAllowed && cur.white < 255) wallRef.current.white = 0
    emit({ ...cur, white: clamped })
    if (clamped <= minAllowed) {
      if (wallRef.current.white !== -1) {
        wallRef.current.white = -1
        answerLimit(-1, `White point reached limit ${minAllowed}`)
      }
    } else if (clamped >= 255) {
      if (wallRef.current.white !== 1) {
        wallRef.current.white = 1
        answerLimit(1, 'White point reached maximum 255')
      }
    } else {
      wallRef.current.white = 0
      clearNotice()
    }
  }

  function updateGamma(target: number) {
    const cur = latestRef.current
    const clamped = round2(clamp(target, MIN_GAMMA, MAX_GAMMA))
    if (cur.gamma > MIN_GAMMA && cur.gamma < MAX_GAMMA) wallRef.current.gamma = 0
    emit({ ...cur, gamma: clamped })
    if (clamped >= MAX_GAMMA) {
      if (wallRef.current.gamma !== -1) {
        wallRef.current.gamma = -1
        answerLimit(-1, `Midtone gamma reached maximum ${MAX_GAMMA.toFixed(2)}`)
      }
    } else if (clamped <= MIN_GAMMA) {
      if (wallRef.current.gamma !== 1) {
        wallRef.current.gamma = 1
        answerLimit(1, `Midtone gamma reached minimum ${MIN_GAMMA.toFixed(2)}`)
      }
    } else {
      wallRef.current.gamma = 0
      clearNotice()
    }
  }

  function measureRail() {
    const rect = railRef.current?.getBoundingClientRect()
    if (rect && rect.width > 0) {
      const box = { left: rect.left, width: rect.width }
      railBoxRef.current = box
      return box
    }
    return null
  }

  function fractionFromClientX(clientX: number, useCached: boolean) {
    const box = (useCached ? railBoxRef.current : null) ?? measureRail()
    if (!box || box.width <= 0) return 0
    return clamp((clientX - box.left) / box.width, 0, 1)
  }

  function applyDrag(kind: HandleKind, fraction: number) {
    const cur = latestRef.current
    if (kind === 'black') {
      updateBlack(Math.round(fraction * 255))
    } else if (kind === 'white') {
      updateWhite(Math.round(fraction * 255))
    } else {
      const bPos = cur.black / 255
      const wPos = cur.white / 255
      const span = Math.max(1 / 255, wPos - bPos)
      const rawT = (fraction - bPos) / span
      const t = clamp((rawT - 0.04) / 0.92, 0, 1)
      updateGamma(unitToGamma(t))
    }
  }

  const applyDragRef = useRef(applyDrag)
  applyDragRef.current = applyDrag

  function flushPendingMove() {
    rafRef.current = 0
    const kind = dragHandleRef.current
    const clientX = pendingClientXRef.current
    pendingClientXRef.current = null
    if (!kind || clientX === null) return
    applyDragRef.current(kind, fractionFromClientX(clientX, true))
  }

  function beginHandleDrag(kind: HandleKind, e: ReactPointerEvent<HTMLElement>, applyImmediately: boolean) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    measureRail()
    const refMap = { black: blackRef, gamma: gammaRef, white: whiteRef }
    const handleEl = refMap[kind].current
    if (handleEl) {
      fromPointer(handleEl)
      handleEl.focus({ preventScroll: true })
    }
    if (e.currentTarget !== handleEl) fromPointer(e.currentTarget)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic pointer events may not carry an active pointer id.
    }
    releaseSelectionRef.current?.()
    releaseSelectionRef.current = holdSelection(e.currentTarget)
    dragHandleRef.current = kind
    dragPointerIdRef.current = e.pointerId
    setDraggingHandle(kind)
    if (applyImmediately) applyDrag(kind, fractionFromClientX(e.clientX, true))
  }

  function moveHandleDrag(e: ReactPointerEvent<HTMLElement>) {
    const kind = dragHandleRef.current
    if (disabled || !kind || !e.isPrimary || dragPointerIdRef.current !== e.pointerId) return
    pendingClientXRef.current = e.clientX
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(flushPendingMove)
    }
  }

  function endHandleDrag(e: ReactPointerEvent<HTMLElement>, commitPending: boolean) {
    if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) return
    if (commitPending && dragHandleRef.current && pendingClientXRef.current !== null) {
      const kind = dragHandleRef.current
      const clientX = pendingClientXRef.current
      cancelPendingMove()
      applyDrag(kind, fractionFromClientX(clientX, true))
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore if capture was already released.
    }
    clearDrag()
  }

  function handleRailPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    const f = fractionFromClientX(e.clientX, false)
    const cur = latestRef.current
    const positions: [HandleKind, number][] = [
      ['black', cur.black / 255],
      ['gamma', midtoneFraction(cur)],
      ['white', cur.white / 255],
    ]
    let nearest: HandleKind = 'gamma'
    let best = Infinity
    for (const [kind, pos] of positions) {
      const dist = Math.abs(f - pos)
      if (dist < best) {
        best = dist
        nearest = kind
      }
    }
    beginHandleDrag(nearest, e, true)
  }

  function handleSliderKeyDown(kind: HandleKind, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    const cur = latestRef.current
    if (kind === 'black') {
      const step = e.shiftKey ? 10 : 1
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault()
        updateBlack(cur.black - step)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault()
        updateBlack(cur.black + step)
      } else if (e.key === 'PageDown') {
        e.preventDefault()
        updateBlack(cur.black - 10)
      } else if (e.key === 'PageUp') {
        e.preventDefault()
        updateBlack(cur.black + 10)
      } else if (e.key === 'Home') {
        e.preventDefault()
        updateBlack(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        updateBlack(cur.white - 1)
      }
      return
    }
    if (kind === 'white') {
      const step = e.shiftKey ? 10 : 1
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault()
        updateWhite(cur.white - step)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault()
        updateWhite(cur.white + step)
      } else if (e.key === 'PageDown') {
        e.preventDefault()
        updateWhite(cur.white - 10)
      } else if (e.key === 'PageUp') {
        e.preventDefault()
        updateWhite(cur.white + 10)
      } else if (e.key === 'Home') {
        e.preventDefault()
        updateWhite(cur.black + 1)
      } else if (e.key === 'End') {
        e.preventDefault()
        updateWhite(255)
      }
      return
    }
    // Midtone gamma handle: Left / Up brightens (higher gamma), Right / Down darkens (lower gamma).
    const step = e.shiftKey ? 0.25 : 0.05
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      updateGamma(cur.gamma + step)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      updateGamma(cur.gamma - step)
    } else if (e.key === 'PageUp') {
      e.preventDefault()
      updateGamma(cur.gamma + 0.25)
    } else if (e.key === 'PageDown') {
      e.preventDefault()
      updateGamma(cur.gamma - 0.25)
    } else if (e.key === 'Home') {
      e.preventDefault()
      updateGamma(MAX_GAMMA)
    } else if (e.key === 'End') {
      e.preventDefault()
      updateGamma(MIN_GAMMA)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      updateGamma(1)
    }
  }

  function handleChannelKeyDown(index: number, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled || availableChannels.length < 2 || e.altKey || e.ctrlKey || e.metaKey) return
    const rtl = e.currentTarget.matches(':dir(rtl)')
    const forward = rtl ? -1 : 1
    let next = -1
    if (e.key === 'ArrowRight') next = (index + availableChannels.length + forward) % availableChannels.length
    else if (e.key === 'ArrowLeft') next = (index + availableChannels.length - forward) % availableChannels.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = availableChannels.length - 1
    if (next < 0) return
    e.preventDefault()
    setChannel(availableChannels[next])
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus()
  }

  const { curvePaths, prefixSums } = useMemo(() => {
    const luma = data.luminance ?? []
    const curves: { key: 'luminance' | 'red' | 'green' | 'blue'; bins: readonly number[] }[] =
      resolvedChannel === 'rgb'
        ? [
            ...(data.red?.length ? [{ key: 'red' as const, bins: data.red }] : []),
            ...(data.green?.length ? [{ key: 'green' as const, bins: data.green }] : []),
            ...(data.blue?.length ? [{ key: 'blue' as const, bins: data.blue }] : []),
          ]
        : resolvedChannel === 'red' && data.red?.length
          ? [{ key: 'red', bins: data.red }]
          : resolvedChannel === 'green' && data.green?.length
            ? [{ key: 'green', bins: data.green }]
            : resolvedChannel === 'blue' && data.blue?.length
              ? [{ key: 'blue', bins: data.blue }]
              : [{ key: 'luminance', bins: luma }]

    const peak = maxBin(curves.map((c) => c.bins))
    const built: CurvePath[] = curves.map(({ key, bins }) => {
      const { line, area } = buildPaths(bins, peak)
      return { key, line, area }
    })

    const activeBins =
      resolvedChannel === 'red' && data.red?.length
        ? data.red
        : resolvedChannel === 'green' && data.green?.length
          ? data.green
          : resolvedChannel === 'blue' && data.blue?.length
            ? data.blue
            : luma.length
              ? luma
              : curves[0]?.bins ?? []

    return {
      curvePaths: built,
      prefixSums: buildPrefixBins(activeBins),
    }
  }, [data, resolvedChannel])

  const clip = computeClipping(prefixSums, levels.black, levels.white)
  const blackPos = levels.black / 255
  const whitePos = levels.white / 255
  const gammaPos = midtoneFraction(levels)
  const isDefault = levels.black === 0 && levels.gamma === 1 && levels.white === 255

  return (
    <div
      className="iris ir-histogram"
      role="group"
      aria-label={label}
      data-colored={colored || undefined}
      data-disabled={disabled || undefined}
      data-dragging={draggingHandle || undefined}
    >
      <div className="ir-histogram-head">
        <span className="ir-histogram-title ir-cut">{label}</span>
        <div className="ir-histogram-tools">
          {availableChannels.length > 1 && (
            <div className="ir-histogram-channels" role="radiogroup" aria-label={`${label} channel`}>
              {availableChannels.map((ch, idx) => (
                <button
                  key={ch}
                  type="button"
                  role="radio"
                  {...pressFeedback}
                  className="ir-histogram-channel"
                  aria-checked={resolvedChannel === ch}
                  aria-label={CHANNEL_META[ch].full}
                  tabIndex={resolvedChannel === ch ? 0 : -1}
                  disabled={disabled}
                  data-channel={ch}
                  onClick={() => setChannel(ch)}
                  onKeyDown={(e) => handleChannelKeyDown(idx, e)}
                >
                  <span className="ir-contact">{CHANNEL_META[ch].short}</span>
                </button>
              ))}
            </div>
          )}
          <ActionKey
            aria-label="Reset levels"
            title="Reset levels"
            disabled={disabled || isDefault}
            onClick={() => {
              wallRef.current = { black: -1, white: 1, gamma: 0 }
              emit(DEFAULT_LEVELS)
              setNotice('Levels reset to defaults')
            }}
          >
            <RotateCcw size={13} aria-hidden />
          </ActionKey>
        </div>
      </div>

      <div className="ir-histogram-stage">
        <div className="ir-histogram-clip-bar">
          <span className="ir-value ir-histogram-clip" data-clipped={clip.shadows > 0.5 || undefined}>
            <i aria-hidden />
            Shadows {clip.shadows.toFixed(1)}%
          </span>
          <span className="ir-value ir-histogram-clip" data-clipped={clip.highlights > 0.5 || undefined}>
            Highlights {clip.highlights.toFixed(1)}%
            <i aria-hidden />
          </span>
        </div>

        <div className="ir-histogram-plot">
          <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" aria-hidden>
            <HistogramStaticCurves paths={curvePaths} />

            {/* Shadow & highlight clipped region veils */}
            {levels.black > 0 && (
              <rect x="0" y="0" width={blackPos * VIEW_W} height={VIEW_H} className="ir-histogram-veil" />
            )}
            {levels.white < 255 && (
              <rect
                x={whitePos * VIEW_W}
                y="0"
                width={(1 - whitePos) * VIEW_W}
                height={VIEW_H}
                className="ir-histogram-veil"
              />
            )}

            {/* Vertical level guidelines */}
            <line
              x1={blackPos * VIEW_W}
              y1="0"
              x2={blackPos * VIEW_W}
              y2={VIEW_H}
              className="ir-histogram-guide"
              data-active={draggingHandle === 'black' || undefined}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={gammaPos * VIEW_W}
              y1="0"
              x2={gammaPos * VIEW_W}
              y2={VIEW_H}
              className="ir-histogram-guide ir-histogram-guide-mid"
              data-active={draggingHandle === 'gamma' || undefined}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={whitePos * VIEW_W}
              y1="0"
              x2={whitePos * VIEW_W}
              y2={VIEW_H}
              className="ir-histogram-guide"
              data-active={draggingHandle === 'white' || undefined}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <span className="ir-sr" id={hintId}>
          Use Left and Right arrows to adjust. Hold Shift or use Page Up and Page Down for larger steps. Home and End
          jump to the limits.
        </span>

        <div
          ref={railRef}
          className="ir-histogram-rail"
          onPointerDown={handleRailPointerDown}
          onPointerMove={moveHandleDrag}
          onPointerUp={(e) => endHandleDrag(e, true)}
          onPointerCancel={(e) => endHandleDrag(e, false)}
          onLostPointerCapture={() => {
            if (dragHandleRef.current) clearDrag()
          }}
        >
          <div ref={rampRef} className="ir-histogram-ramp" aria-hidden />

          <button
            ref={blackRef}
            type="button"
            role="slider"
            className="ir-histogram-handle ir-histogram-handle-black"
            style={{ left: pct(blackPos) }}
            disabled={disabled}
            data-dragging={draggingHandle === 'black' || undefined}
            aria-label="Black point"
            aria-valuemin={0}
            aria-valuemax={levels.white - 1}
            aria-valuenow={levels.black}
            aria-valuetext={String(levels.black)}
            aria-describedby={hintId}
            onPointerDown={(e) => beginHandleDrag('black', e, false)}
            onPointerMove={moveHandleDrag}
            onPointerUp={(e) => endHandleDrag(e, true)}
            onPointerCancel={(e) => endHandleDrag(e, false)}
            onLostPointerCapture={() => {
              if (dragHandleRef.current === 'black') clearDrag()
            }}
            onKeyDown={(e) => handleSliderKeyDown('black', e)}
          >
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
              <path d="M6 1.5 10.5 10.5H1.5Z" />
            </svg>
          </button>

          <button
            ref={gammaRef}
            type="button"
            role="slider"
            className="ir-histogram-handle ir-histogram-handle-gamma"
            style={{ left: pct(gammaPos) }}
            disabled={disabled}
            data-dragging={draggingHandle === 'gamma' || undefined}
            aria-label="Midtone gamma"
            aria-valuemin={MIN_GAMMA}
            aria-valuemax={MAX_GAMMA}
            aria-valuenow={levels.gamma}
            aria-valuetext={levels.gamma.toFixed(2)}
            aria-describedby={hintId}
            onPointerDown={(e) => beginHandleDrag('gamma', e, false)}
            onPointerMove={moveHandleDrag}
            onPointerUp={(e) => endHandleDrag(e, true)}
            onPointerCancel={(e) => endHandleDrag(e, false)}
            onLostPointerCapture={() => {
              if (dragHandleRef.current === 'gamma') clearDrag()
            }}
            onKeyDown={(e) => handleSliderKeyDown('gamma', e)}
          >
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
              <path d="M6 1.5 10.5 10.5H1.5Z" />
            </svg>
          </button>

          <button
            ref={whiteRef}
            type="button"
            role="slider"
            className="ir-histogram-handle ir-histogram-handle-white"
            style={{ left: pct(whitePos) }}
            disabled={disabled}
            data-dragging={draggingHandle === 'white' || undefined}
            aria-label="White point"
            aria-valuemin={levels.black + 1}
            aria-valuemax={255}
            aria-valuenow={levels.white}
            aria-valuetext={String(levels.white)}
            aria-describedby={hintId}
            onPointerDown={(e) => beginHandleDrag('white', e, false)}
            onPointerMove={moveHandleDrag}
            onPointerUp={(e) => endHandleDrag(e, true)}
            onPointerCancel={(e) => endHandleDrag(e, false)}
            onLostPointerCapture={() => {
              if (dragHandleRef.current === 'white') clearDrag()
            }}
            onKeyDown={(e) => handleSliderKeyDown('white', e)}
          >
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
              <path d="M6 1.5 10.5 10.5H1.5Z" />
            </svg>
          </button>
        </div>

        <div ref={readoutRef} className="ir-histogram-readout">
          <span className="ir-histogram-stat">
            <small>Black</small>
            <span className="ir-value" data-active={draggingHandle === 'black' || undefined}>
              {levels.black}
            </span>
          </span>
          <span className="ir-histogram-stat ir-histogram-stat-mid">
            <small>Gamma</small>
            <span className="ir-value" data-active={draggingHandle === 'gamma' || undefined}>
              {levels.gamma.toFixed(2)}
            </span>
          </span>
          <span className="ir-histogram-stat ir-histogram-stat-end">
            <small>White</small>
            <span className="ir-value" data-active={draggingHandle === 'white' || undefined}>
              {levels.white}
            </span>
          </span>
        </div>
      </div>

      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {notice}
      </span>
    </div>
  )
}
