import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import CircleCheck from 'lucide-react/icons/circle-check'
import Pause from 'lucide-react/icons/pause'
import Play from 'lucide-react/icons/play'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, useValue } from './shared'

export type CountdownMode = 'countdown' | 'stopwatch'
export type CountdownSize = 'small' | 'medium' | 'large'

export interface CountdownProps {
  duration: number
  label?: string
  mode?: CountdownMode
  autoStart?: boolean
  running?: boolean
  onRunningChange?: (running: boolean) => void
  controls?: boolean
  showProgress?: boolean
  showHours?: boolean
  warnBelow?: number
  size?: CountdownSize
  onComplete?: () => void
  onTick?: (seconds: number) => void
  plain?: boolean
}

function formatClock(totalSeconds: number, withHours: boolean) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const mm = String(withHours ? minutes : Math.floor(safe / 60)).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  if (withHours) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`
  }
  return `${mm}:${ss}`
}

function formatIsoDuration(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return `PT${hours > 0 ? `${hours}H` : ''}${minutes}M${seconds}S`
}

export function Countdown({
  duration,
  label,
  mode = 'countdown',
  autoStart = false,
  running,
  onRunningChange,
  controls = true,
  showProgress = true,
  showHours = false,
  warnBelow,
  size = 'medium',
  onComplete,
  onTick,
  plain,
}: CountdownProps) {
  const baseId = useId()
  const labelId = label ? `${baseId}-label` : undefined

  const safeDurationMs =
    typeof duration === 'number' && Number.isFinite(duration) && duration > 0
      ? Math.round(duration * 1000)
      : 0
  const safeDurationSec = Math.ceil(safeDurationMs / 1000)
  const safeWarnBelow =
    typeof warnBelow === 'number' && Number.isFinite(warnBelow) && warnBelow > 0
      ? warnBelow
      : undefined

  const initialMs = mode === 'countdown' ? safeDurationMs : 0

  const [ms, setMs] = useState(initialMs)
  const [isRunning, setIsRunning] = useValue(
    {
      value: running,
      defaultValue: autoStart,
      onValueChange: onRunningChange,
    },
    false
  )
  const [animated, setAnimated] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [toggleCycles, setToggleCycles] = useState(0)

  const timeRef = useRef<HTMLTimeElement>(null)
  const msRef = useRef(ms)
  msRef.current = ms
  const anchorRef = useRef<{ startWall: number; startMs: number } | null>(null)
  const onCompleteRef = useRef(onComplete)
  const onTickRef = useRef(onTick)
  const setRunningRef = useRef(setIsRunning)
  const warnedRef = useRef(false)
  const completedRef = useRef(false)
  const mountedRef = useRef(false)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    onTickRef.current = onTick
  }, [onTick])

  useEffect(() => {
    setRunningRef.current = setIsRunning
  }, [setIsRunning])

  useEffect(() => {
    mountedRef.current = true
    const frame = window.requestAnimationFrame(() => setAnimated(true))
    return () => {
      mountedRef.current = false
      anchorRef.current = null
      window.cancelAnimationFrame(frame)
    }
  }, [])

  // Sync cleanly when duration or mode prop changes.
  const prevConfigRef = useRef({ safeDurationMs, mode })
  useEffect(() => {
    const prev = prevConfigRef.current
    if (prev.safeDurationMs !== safeDurationMs || prev.mode !== mode) {
      prevConfigRef.current = { safeDurationMs, mode }
      anchorRef.current = null
      const nextMs = mode === 'countdown' ? safeDurationMs : 0
      msRef.current = nextMs
      setMs(nextMs)
      warnedRef.current = false
      completedRef.current = false
    }
  }, [safeDurationMs, mode])

  function announce(message: string) {
    setAnnouncement('')
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => setAnnouncement(message))
  }

  // Drift-free second-aligned timer with guaranteed cleanup on pause or unmount.
  useEffect(() => {
    if (!isRunning) return
    if (mode === 'countdown' && msRef.current <= 0) {
      setRunningRef.current(false)
      return
    }

    const startWall = performance.now()
    const startMs = msRef.current
    anchorRef.current = { startWall, startMs }
    let timerId = 0
    let lastSec =
      mode === 'countdown' ? Math.ceil(startMs / 1000) : Math.floor(startMs / 1000)

    function step() {
      const anchor = anchorRef.current
      if (!anchor) return
      const elapsed = performance.now() - anchor.startWall

      if (mode === 'countdown') {
        const nextMs = Math.max(0, anchor.startMs - elapsed)
        const nextSec = Math.ceil(nextMs / 1000)
        msRef.current = nextMs
        setMs(nextMs)

        if (nextSec !== lastSec) {
          lastSec = nextSec
          onTickRef.current?.(nextSec)
          if (
            safeWarnBelow !== undefined &&
            !warnedRef.current &&
            nextSec > 0 &&
            nextSec <= safeWarnBelow
          ) {
            warnedRef.current = true
            announce(`${nextSec} ${nextSec === 1 ? 'second' : 'seconds'} remaining`)
          }
        }

        if (nextMs <= 0) {
          anchorRef.current = null
          if (!completedRef.current) {
            completedRef.current = true
            respond(timeRef.current, 'pop')
            announce('Countdown finished')
            onCompleteRef.current?.()
          }
          setRunningRef.current(false)
          return
        }

        const rem = nextMs % 1000
        const wait = rem === 0 ? Math.min(1000, nextMs) : rem
        timerId = window.setTimeout(step, Math.max(16, Math.round(wait)))
      } else {
        const nextMs = anchor.startMs + elapsed
        const nextSec = Math.floor(nextMs / 1000)
        msRef.current = nextMs
        setMs(nextMs)

        if (nextSec !== lastSec) {
          lastSec = nextSec
          onTickRef.current?.(nextSec)
        }

        if (safeDurationMs > 0 && nextMs >= safeDurationMs && !completedRef.current) {
          completedRef.current = true
          respond(timeRef.current, 'pop')
          announce('Target duration reached')
          onCompleteRef.current?.()
        }

        const wait = 1000 - (nextMs % 1000)
        timerId = window.setTimeout(step, Math.max(16, Math.round(wait)))
      }
    }

    const initialWait =
      mode === 'countdown'
        ? (() => {
            const rem = startMs % 1000
            return rem === 0 ? Math.min(1000, startMs) : rem
          })()
        : 1000 - (startMs % 1000)

    timerId = window.setTimeout(step, Math.max(16, Math.round(initialWait)))

    return () => {
      window.clearTimeout(timerId)
      const anchor = anchorRef.current
      anchorRef.current = null
      if (!anchor || !mountedRef.current) return
      const elapsed = performance.now() - anchor.startWall
      const snapshot =
        mode === 'countdown'
          ? Math.max(0, anchor.startMs - elapsed)
          : anchor.startMs + elapsed
      msRef.current = snapshot
      setMs(snapshot)
    }
  }, [isRunning, mode, safeDurationMs, safeWarnBelow])

  const displaySeconds =
    mode === 'countdown' ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
  const useHours = showHours || safeDurationSec >= 3600 || displaySeconds >= 3600
  const formattedTime = formatClock(displaySeconds, useHours)

  const finished = mode === 'countdown' && safeDurationMs > 0 && displaySeconds === 0
  const lowTime =
    mode === 'countdown' &&
    !finished &&
    safeWarnBelow !== undefined &&
    displaySeconds > 0 &&
    displaySeconds <= safeWarnBelow

  const atInitial =
    !isRunning && (mode === 'countdown' ? ms >= safeDurationMs : ms === 0)

  const progressFraction =
    safeDurationMs > 0
      ? mode === 'countdown'
        ? clamp(ms / safeDurationMs, 0, 1)
        : clamp(ms / safeDurationMs, 0, 1)
      : 0

  const renderTrack = showProgress && safeDurationMs > 0
  const canStart = mode === 'stopwatch' || safeDurationMs > 0

  function handleToggleRun() {
    if (!canStart) return
    setToggleCycles((n) => n + 1)

    if (isRunning) {
      let pausedMs = msRef.current
      if (anchorRef.current) {
        const elapsed = performance.now() - anchorRef.current.startWall
        pausedMs =
          mode === 'countdown'
            ? Math.max(0, anchorRef.current.startMs - elapsed)
            : anchorRef.current.startMs + elapsed
        anchorRef.current = null
        msRef.current = pausedMs
        setMs(pausedMs)
      }
      setIsRunning(false)
      const pausedSec = mode === 'countdown' ? Math.ceil(pausedMs / 1000) : Math.floor(pausedMs / 1000)
      announce(`Paused at ${formatClock(pausedSec, useHours)}`)
      return
    }

    if (mode === 'countdown' && msRef.current <= 0) {
      msRef.current = safeDurationMs
      setMs(safeDurationMs)
      warnedRef.current = false
      completedRef.current = false
    } else if (
      mode === 'countdown' &&
      safeWarnBelow !== undefined &&
      Math.ceil(msRef.current / 1000) <= safeWarnBelow
    ) {
      warnedRef.current = true
    }

    setIsRunning(true)
    announce(mode === 'countdown' ? 'Countdown started' : 'Stopwatch started')
  }

  function handleReset() {
    anchorRef.current = null
    const nextMs = mode === 'countdown' ? safeDurationMs : 0
    setIsRunning(false)
    msRef.current = nextMs
    setMs(nextMs)
    warnedRef.current = false
    completedRef.current = false
    const resetText = formatClock(
      mode === 'countdown' ? Math.ceil(nextMs / 1000) : 0,
      useHours
    )
    announce(`Reset to ${resetText}`)
  }

  const regionName = label ?? (mode === 'countdown' ? 'Countdown' : 'Stopwatch')
  const actionLabel = isRunning ? 'Pause' : 'Start'

  return (
    <div
      className="iris ir-countdown"
      role="group"
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : regionName}
      data-size={size}
      data-mode={mode}
      data-running={isRunning || undefined}
      data-warn={lowTime || undefined}
      data-finished={finished || undefined}
      data-animated={animated || undefined}
      data-plain={plain || undefined}
    >
      {(label || lowTime || finished) && (
        <div className="ir-countdown-head">
          {label && (
            <span id={labelId} className="ir-countdown-label ir-cut">
              {label}
            </span>
          )}
          {finished ? (
            <span
              key="finished"
              className={animated ? 'ir-countdown-status ir-change' : 'ir-countdown-status'}
              data-tone="positive"
            >
              <CircleCheck size={12} aria-hidden="true" />
              <span>Finished</span>
            </span>
          ) : lowTime ? (
            <span
              key="low"
              className={animated ? 'ir-countdown-status ir-change' : 'ir-countdown-status'}
              data-tone="caution"
            >
              <TriangleAlert size={12} aria-hidden="true" />
              <span>Low time</span>
            </span>
          ) : null}
        </div>
      )}

      <div className="ir-countdown-main">
        <time
          ref={timeRef}
          className="ir-countdown-time"
          role="timer"
          aria-live="off"
          aria-label={`${regionName} ${formattedTime}`}
          dateTime={formatIsoDuration(displaySeconds)}
        >
          {formattedTime}
        </time>

        {controls && (
          <div className="ir-countdown-controls">
            <button
              type="button"
              {...pressFeedback}
              className="ir-countdown-primary"
              aria-label={`${actionLabel} ${regionName}`}
              disabled={!canStart}
              onClick={handleToggleRun}
            >
              <span className="ir-contact">
                <span className="ir-countdown-btn-icon" aria-hidden="true">
                  {isRunning ? (
                    <Pause
                      key={`pause-${toggleCycles}`}
                      className={toggleCycles > 0 ? 'ir-change' : undefined}
                      size={13}
                    />
                  ) : (
                    <Play
                      key={`play-${toggleCycles}`}
                      className={toggleCycles > 0 ? 'ir-change' : undefined}
                      size={13}
                    />
                  )}
                </span>
                <span className="ir-countdown-btn-text">
                  <span className="ir-countdown-btn-sizer" aria-hidden="true">
                    Pause
                  </span>
                  <span
                    key={`${actionLabel}-${toggleCycles}`}
                    className={toggleCycles > 0 ? 'ir-change' : undefined}
                  >
                    {actionLabel}
                  </span>
                </span>
              </span>
            </button>

            <button
              type="button"
              {...pressFeedback}
              className="ir-action ir-countdown-reset"
              aria-label={`Reset ${regionName}`}
              title="Reset"
              disabled={atInitial}
              onClick={handleReset}
            >
              <span>
                <RotateCcw size={14} aria-hidden="true" />
              </span>
            </button>
          </div>
        )}
      </div>

      {renderTrack && (
        <div
          className="ir-countdown-track"
          aria-hidden="true"
          style={{ '--ir-countdown-progress': progressFraction } as CSSProperties}
        >
          <span className="ir-countdown-fill" />
        </div>
      )}

      <span className="ir-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
    </div>
  )
}
