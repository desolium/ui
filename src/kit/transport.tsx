import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import Pause from 'lucide-react/icons/pause'
import Play from 'lucide-react/icons/play'
import Repeat from 'lucide-react/icons/repeat'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import RotateCw from 'lucide-react/icons/rotate-cw'
import SkipBack from 'lucide-react/icons/skip-back'
import SkipForward from 'lucide-react/icons/skip-forward'
import { fromPointer, pressFeedback, pulse } from './press'
import { respond } from './respond'
import { ActionKey, clamp, holdSelection, useValue, type ValueProps } from './shared'

export interface TransportProps extends ValueProps<number> {
  label: string
  duration: number
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (playing: boolean) => void
  buffered?: number
  skip?: number
  loop?: boolean
  onLoopChange?: (loop: boolean) => void
  title?: ReactNode
  onPrevious?: () => void
  onNext?: () => void
  hasPrevious?: boolean
  hasNext?: boolean
  disabled?: boolean
}

/** Past this point, Previous returns to the start of the same track first. */
const RESTART_AFTER = 3

function formatTime(seconds: number, showHours: boolean) {
  const whole = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const secs = String(whole % 60).padStart(2, '0')
  if (showHours) return `${hours}:${String(minutes).padStart(2, '0')}:${secs}`
  return `${minutes}:${secs}`
}

function spokenTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const secs = whole % 60
  const parts: string[] = []
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`)
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`)
  if (secs || !parts.length) parts.push(`${secs} ${secs === 1 ? 'second' : 'seconds'}`)
  return parts.join(' ')
}

interface TransportControlHandlers {
  previous: () => void
  skipBack: () => void
  togglePlay: () => void
  skipForward: () => void
  next: () => void
  toggleLoop: () => void
}

interface TransportControlsProps {
  disabled?: boolean
  hasDuration: boolean
  isPlaying: boolean
  hasLoop: boolean
  isLooping: boolean
  showPrevious: boolean
  showNext: boolean
  hasPrevious: boolean
  hasNext: boolean
  canRestart: boolean
  step: number
  skipUnit: string
  skipBackRef: RefObject<HTMLButtonElement | null>
  skipForwardRef: RefObject<HTMLButtonElement | null>
  handlersRef: RefObject<TransportControlHandlers>
}

const TransportControls = memo(function TransportControls({
  disabled,
  hasDuration,
  isPlaying,
  hasLoop,
  isLooping,
  showPrevious,
  showNext,
  hasPrevious,
  hasNext,
  canRestart,
  step,
  skipUnit,
  skipBackRef,
  skipForwardRef,
  handlersRef,
}: TransportControlsProps) {
  return (
    <div className="ir-transport-controls">
      <div className="ir-transport-main">
        {showPrevious && (
          <ActionKey
            className="ir-transport-key"
            disabled={disabled || (!hasPrevious && !canRestart)}
            aria-label={canRestart ? 'Back to start' : 'Previous track'}
            title={canRestart ? 'Back to start' : 'Previous track'}
            onClick={() => handlersRef.current.previous()}
          >
            <SkipBack size={15} fill="currentColor" aria-hidden />
          </ActionKey>
        )}
        <ActionKey
          ref={skipBackRef}
          className="ir-transport-key"
          disabled={disabled || !hasDuration}
          aria-label={`Skip back ${step} ${skipUnit}`}
          title={`Skip back ${step} ${skipUnit}`}
          onClick={() => handlersRef.current.skipBack()}
        >
          <RotateCcw size={16} aria-hidden />
        </ActionKey>
        <button
          type="button"
          {...pressFeedback}
          className="ir-transport-play"
          disabled={disabled}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={() => handlersRef.current.togglePlay()}
        >
          <span className="ir-transport-play-content">
            <span key={isPlaying ? 'pause' : 'play'} className="ir-change">
              {isPlaying ? (
                <Pause size={14} fill="currentColor" aria-hidden />
              ) : (
                <Play size={14} fill="currentColor" aria-hidden />
              )}
            </span>
          </span>
        </button>
        <ActionKey
          ref={skipForwardRef}
          className="ir-transport-key"
          disabled={disabled || !hasDuration}
          aria-label={`Skip forward ${step} ${skipUnit}`}
          title={`Skip forward ${step} ${skipUnit}`}
          onClick={() => handlersRef.current.skipForward()}
        >
          <RotateCw size={16} aria-hidden />
        </ActionKey>
        {showNext && (
          <ActionKey
            className="ir-transport-key"
            disabled={disabled || !hasNext}
            aria-label="Next track"
            title="Next track"
            onClick={() => handlersRef.current.next()}
          >
            <SkipForward size={15} fill="currentColor" aria-hidden />
          </ActionKey>
        )}
      </div>

      {hasLoop && (
        <ActionKey
          className="ir-transport-loop"
          disabled={disabled}
          aria-label="Loop"
          title="Loop"
          aria-pressed={isLooping}
          onClick={() => handlersRef.current.toggleLoop()}
        >
          <Repeat size={15} aria-hidden />
        </ActionKey>
      )}
    </div>
  )
})

interface ScrubDrag {
  pointerId: number
  left: number
  width: number
  pendingX: number | null
  raf: number
}

export function Transport({
  label,
  duration,
  playing,
  defaultPlaying,
  onPlayingChange,
  buffered,
  skip = 5,
  loop,
  onLoopChange,
  title,
  onPrevious,
  onNext,
  hasPrevious = true,
  hasNext = true,
  disabled,
  ...props
}: TransportProps) {
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0
  const [rawTime, setTime] = useValue(props, 0)
  const [isPlaying, setPlaying] = useValue<boolean>(
    { value: playing, defaultValue: defaultPlaying, onValueChange: onPlayingChange },
    false
  )
  const hasLoop = loop !== undefined || onLoopChange !== undefined
  const [isLooping, setLooping] = useValue<boolean>({ value: loop, onValueChange: onLoopChange }, false)

  const [scrubTime, setScrubTime] = useState<number | null>(null)
  const [edge, setEdge] = useState<'start' | 'end' | null>(null)
  const [notice, setNotice] = useState('')

  const scrubDragRef = useRef<ScrubDrag | null>(null)
  const latestScrub = useRef<number | null>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const elapsedRef = useRef<HTMLSpanElement>(null)
  const totalRef = useRef<HTMLSpanElement>(null)
  const skipBackRef = useRef<HTMLButtonElement>(null)
  const skipForwardRef = useRef<HTMLButtonElement>(null)
  const edgeTimerRef = useRef(0)
  const scrubWallRef = useRef<'start' | 'end' | null>(null)
  const keyWallRef = useRef<'start' | 'end' | null>(null)
  const userEndHandledRef = useRef(false)

  const committed = Number.isFinite(rawTime) ? clamp(rawTime, 0, total) : 0
  const scrubbing = !disabled && scrubTime !== null
  const current = scrubbing ? clamp(scrubTime, 0, total) : committed
  const bufferedEnd =
    buffered !== undefined && Number.isFinite(buffered) ? clamp(buffered, 0, total) : 0
  const step = Number.isFinite(skip) && skip > 0 ? skip : 5
  const progress = total > 0 ? current / total : 0
  const bufferedProgress = total > 0 ? bufferedEnd / total : 0
  const showHours = total >= 3600
  const skipUnit = step === 1 ? 'second' : 'seconds'
  const prevRef = useRef({ time: committed, playing: isPlaying })

  function clearEdge() {
    window.clearTimeout(edgeTimerRef.current)
    edgeTimerRef.current = 0
    setEdge(null)
    setNotice('')
  }

  function markEdge(side: 'start' | 'end', message: string) {
    setEdge(side)
    setNotice(message)
    window.clearTimeout(edgeTimerRef.current)
    edgeTimerRef.current = window.setTimeout(() => {
      setEdge(null)
      setNotice('')
    }, 1200)
  }

  useEffect(() => {
    const prev = prevRef.current
    prevRef.current = { time: committed, playing: isPlaying }
    const handled = userEndHandledRef.current
    userEndHandledRef.current = false
    if (disabled || total <= 0) return
    if (committed > 0 && committed < total) {
      keyWallRef.current = null
    }
    if (handled) return
    // Real playback completion: active playback arrived at duration.
    if (prev.playing && prev.time < total && committed >= total && !scrubbing) {
      respond(trackRef.current, 'glow')
      respond(totalRef.current, 'pop')
      markEdge('end', 'Playback finished')
    }
  }, [committed, isPlaying, total, disabled, scrubbing])

  function cancelScrubRaf() {
    const active = scrubDragRef.current
    if (active?.raf) {
      cancelAnimationFrame(active.raf)
      active.raf = 0
    }
  }

  useEffect(() => {
    if (!disabled) return
    clearEdge()
    cancelScrubRaf()
    scrubDragRef.current = null
    latestScrub.current = null
    setScrubTime(null)
  }, [disabled])

  useEffect(
    () => () => {
      window.clearTimeout(edgeTimerRef.current)
      cancelScrubRaf()
    },
    []
  )

  function timeInTrack(left: number, width: number, clientX: number) {
    if (width <= 0 || total <= 0) return 0
    const ratio = clamp((clientX - left) / width)
    return Math.round(ratio * total * 1000) / 1000
  }

  function applyScrubPosition(next: number) {
    if (latestScrub.current === next) return
    latestScrub.current = next
    setScrubTime(next)
    if (next >= total) userEndHandledRef.current = true
    setTime(next)
    checkScrubWall(next)
  }

  const applyScrubRef = useRef(applyScrubPosition)
  applyScrubRef.current = applyScrubPosition

  function checkScrubWall(next: number) {
    if (next <= 0) {
      if (scrubWallRef.current !== 'start') {
        scrubWallRef.current = 'start'
        respond(trackRef.current, 'glow')
        respond(elapsedRef.current, 'pop')
        markEdge('start', 'At start')
      }
    } else if (next >= total) {
      if (scrubWallRef.current !== 'end') {
        scrubWallRef.current = 'end'
        userEndHandledRef.current = true
        respond(trackRef.current, 'glow')
        respond(totalRef.current, 'pop')
        markEdge('end', 'Reached end')
      }
    } else {
      scrubWallRef.current = null
      clearEdge()
    }
  }

  function onScrubDown(event: PointerEvent<HTMLDivElement>) {
    if (disabled || total <= 0 || event.button !== 0 || !event.isPrimary) return
    const box = trackRef.current?.getBoundingClientRect()
    if (!box || box.width <= 0) return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic pointer events cannot be captured.
    }
    holdSelection(event.currentTarget)
    fromPointer(event.currentTarget)
    event.currentTarget.focus({ preventScroll: true })
    scrubDragRef.current = {
      pointerId: event.pointerId,
      left: box.left,
      width: box.width,
      pendingX: null,
      raf: 0,
    }
    scrubWallRef.current = current <= 0 ? 'start' : current >= total ? 'end' : null
    latestScrub.current = null
    applyScrubPosition(timeInTrack(box.left, box.width, event.clientX))
  }

  function onScrubMove(event: PointerEvent<HTMLDivElement>) {
    const active = scrubDragRef.current
    if (disabled || !event.isPrimary || !active || active.pointerId !== event.pointerId) return
    active.pendingX = event.clientX
    if (!active.raf) {
      active.raf = requestAnimationFrame(() => {
        const cur = scrubDragRef.current
        if (!cur) return
        cur.raf = 0
        const x = cur.pendingX
        cur.pendingX = null
        if (x !== null) applyScrubRef.current(timeInTrack(cur.left, cur.width, x))
      })
    }
  }

  function finishScrub(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const active = scrubDragRef.current
    if (!active || active.pointerId !== event.pointerId) return
    cancelScrubRaf()
    const pendingX = commit ? active.pendingX : null
    scrubDragRef.current = null
    if (pendingX !== null) {
      latestScrub.current = timeInTrack(active.left, active.width, pendingX)
    }
    const final = latestScrub.current
    latestScrub.current = null
    setScrubTime(null)
    if (commit && final !== null) {
      if (final >= total) userEndHandledRef.current = true
      setTime(final)
      checkScrubWall(final)
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function onScrubKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled || total <= 0) return
    const fine = step < 1 ? step : 1
    const coarse = Math.max(step, fine * 5)
    let raw: number | null = null
    let toStart = false
    let toEnd = false
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      raw = current - (event.shiftKey ? coarse : fine)
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      raw = current + (event.shiftKey ? coarse : fine)
    } else if (event.key === 'PageDown') {
      raw = current - coarse
    } else if (event.key === 'PageUp') {
      raw = current + coarse
    } else if (event.key === 'Home') {
      raw = 0
      toStart = true
    } else if (event.key === 'End') {
      raw = total
      toEnd = true
    }
    if (raw === null) return
    event.preventDefault()
    if (!event.repeat) pulse(event.currentTarget)
    const next = clamp(raw, 0, total)
    if (next >= total) userEndHandledRef.current = true
    setTime(next)

    const pushedStart = raw < 0 || (toStart && current <= 0)
    const pushedEnd = raw > total || (toEnd && current >= total)
    if (pushedStart) {
      if (!event.repeat || keyWallRef.current !== 'start') {
        keyWallRef.current = 'start'
        respond(elapsedRef.current, 'edgeX', -1)
        respond(trackRef.current, 'glow')
        markEdge('start', 'At start')
      }
    } else if (pushedEnd) {
      if (!event.repeat || keyWallRef.current !== 'end') {
        keyWallRef.current = 'end'
        respond(totalRef.current, 'edgeX', 1)
        respond(trackRef.current, 'glow')
        markEdge('end', 'Reached end')
      }
    } else if (next <= 0 && current > 0) {
      keyWallRef.current = 'start'
      respond(trackRef.current, 'glow')
      respond(elapsedRef.current, 'pop')
      markEdge('start', 'At start')
    } else if (next >= total && current < total) {
      keyWallRef.current = 'end'
      respond(trackRef.current, 'glow')
      respond(totalRef.current, 'pop')
      markEdge('end', 'Reached end')
    } else {
      keyWallRef.current = null
      clearEdge()
    }
  }

  function skipBack() {
    if (disabled || total <= 0) return
    const raw = current - step
    const next = clamp(raw, 0, total)
    setTime(next)
    if (raw < 0) {
      keyWallRef.current = 'start'
      respond(skipBackRef.current, 'edgeX', -1)
      respond(elapsedRef.current, 'pop')
      markEdge('start', 'At start')
    } else if (next <= 0 && current > 0) {
      keyWallRef.current = 'start'
      respond(trackRef.current, 'glow')
      respond(elapsedRef.current, 'pop')
      markEdge('start', 'At start')
    } else {
      keyWallRef.current = null
      clearEdge()
    }
  }

  function skipForward() {
    if (disabled || total <= 0) return
    const raw = current + step
    const next = clamp(raw, 0, total)
    if (next >= total) userEndHandledRef.current = true
    setTime(next)
    if (raw > total) {
      keyWallRef.current = 'end'
      respond(skipForwardRef.current, 'edgeX', 1)
      respond(totalRef.current, 'pop')
      markEdge('end', 'Reached end')
    } else if (next >= total && current < total) {
      keyWallRef.current = 'end'
      respond(trackRef.current, 'glow')
      respond(totalRef.current, 'pop')
      markEdge('end', 'Reached end')
    } else {
      keyWallRef.current = null
      clearEdge()
    }
  }

  const canRestart = current > RESTART_AFTER || (!hasPrevious && current > 0)

  function previous() {
    if (disabled) return
    clearEdge()
    if (canRestart) {
      setTime(0)
      respond(elapsedRef.current, 'pop')
    } else if (hasPrevious) onPrevious?.()
  }

  function next() {
    if (disabled || !hasNext) return
    clearEdge()
    onNext?.()
  }

  const handlersRef = useRef<TransportControlHandlers>({
    previous,
    skipBack,
    togglePlay: () => setPlaying(!isPlaying),
    skipForward,
    next,
    toggleLoop: () => setLooping(!isLooping),
  })
  handlersRef.current = {
    previous,
    skipBack,
    togglePlay: () => setPlaying(!isPlaying),
    skipForward,
    next,
    toggleLoop: () => setLooping(!isLooping),
  }

  function onContainerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      disabled ||
      event.defaultPrevented ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.key !== ' '
    )
      return
    const target = event.target
    if (target instanceof Element && target.closest('button, a, input, select, textarea, [contenteditable]')) return
    event.preventDefault()
    setPlaying(!isPlaying)
  }

  return (
    <div
      className="iris ir-transport"
      role="group"
      aria-label={label}
      data-playing={isPlaying || undefined}
      data-disabled={disabled || undefined}
      data-edge={edge ?? undefined}
      onKeyDown={onContainerKeyDown}
    >
      <div className="ir-transport-seek">
        <div
          className="ir-transport-scrub"
          role="slider"
          tabIndex={disabled || total <= 0 ? -1 : 0}
          aria-label={`${label} position`}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.round(current * 100) / 100}
          aria-valuetext={spokenTime(current)}
          aria-disabled={disabled || total <= 0 || undefined}
          data-scrubbing={scrubbing || undefined}
          style={
            {
              '--progress': progress,
              '--buffered': bufferedProgress,
            } as CSSProperties
          }
          onPointerDown={onScrubDown}
          onPointerMove={onScrubMove}
          onPointerUp={(e) => finishScrub(e, true)}
          onPointerCancel={(e) => finishScrub(e, false)}
          onLostPointerCapture={(e) => finishScrub(e, false)}
          onKeyDown={onScrubKeyDown}
        >
          <div ref={trackRef} className="ir-transport-track" aria-hidden>
            {buffered !== undefined && <span className="ir-transport-buffer" />}
            <span className="ir-transport-fill" />
            <span className="ir-transport-thumb" />
          </div>
        </div>
        <div className="ir-transport-times" data-titled={title ? true : undefined}>
          <span ref={elapsedRef} className="ir-value ir-transport-elapsed">
            {formatTime(current, showHours)}
          </span>
          {title && (
            <span className="ir-transport-title ir-cut" role="status">
              {title}
            </span>
          )}
          <span ref={totalRef} className="ir-value ir-transport-total">
            {formatTime(total, showHours)}
          </span>
        </div>
      </div>

      <TransportControls
        disabled={disabled}
        hasDuration={total > 0}
        isPlaying={isPlaying}
        hasLoop={hasLoop}
        isLooping={isLooping}
        showPrevious={Boolean(onPrevious)}
        showNext={Boolean(onNext)}
        hasPrevious={hasPrevious}
        hasNext={hasNext}
        canRestart={canRestart}
        step={step}
        skipUnit={skipUnit}
        skipBackRef={skipBackRef}
        skipForwardRef={skipForwardRef}
        handlersRef={handlersRef}
      />

      <span className="ir-sr" role="status">
        {notice}
      </span>
    </div>
  )
}
