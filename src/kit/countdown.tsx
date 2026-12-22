import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import CircleCheck from 'lucide-react/icons/circle-check'
import Pause from 'lucide-react/icons/pause'
import Play from 'lucide-react/icons/play'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import { fromPointer, pressFeedback } from './press'
import { respond } from './respond'
import { clamp, useValue } from './shared'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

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

interface TickSnapshot {
  ms: number
  seconds: number
}

interface TickStore {
  getSnapshot: () => TickSnapshot
  set: (ms: number, mode: CountdownMode) => void
  subscribe: (listener: () => void) => () => void
}

interface Milestones {
  finished: boolean
  lowTime: boolean
  atInitialMs: boolean
  overHour: boolean
}

function toDisplaySeconds(ms: number, mode: CountdownMode) {
  return mode === 'countdown' ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
}

function createTickStore(initialMs: number, mode: CountdownMode): TickStore {
  let snap: TickSnapshot = {
    ms: initialMs,
    seconds: toDisplaySeconds(initialMs, mode),
  }
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => snap,
    set(ms: number, nextMode: CountdownMode) {
      const seconds = toDisplaySeconds(ms, nextMode)
      if (snap.ms === ms && snap.seconds === seconds) return
      snap = { ms, seconds }
      for (const listener of listeners) listener()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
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

const selectHours = (sec: number) => String(Math.floor(Math.max(0, sec) / 3600)).padStart(2, '0')
const selectMinTens = (sec: number) =>
  String(Math.floor((Math.floor(Math.max(0, sec) / 60) % 60) / 10))
const selectMinOnes = (sec: number) => String(Math.floor(Math.max(0, sec) / 60) % 10)
const selectSecTens = (sec: number) => String(Math.floor((Math.max(0, sec) % 60) / 10))
const selectSecOnes = (sec: number) => String(Math.max(0, sec) % 10)

const ClockPart = memo(function ClockPart({
  store,
  select,
}: {
  store: TickStore
  select: (seconds: number) => string
}) {
  const text = useSyncExternalStore(
    store.subscribe,
    () => select(store.getSnapshot().seconds),
    () => select(store.getSnapshot().seconds)
  )
  return <span>{text}</span>
})

function sameMilestones(a: Milestones, b: Milestones) {
  return (
    a.finished === b.finished &&
    a.lowTime === b.lowTime &&
    a.atInitialMs === b.atInitialMs &&
    a.overHour === b.overHour
  )
}

function computeMilestones(
  ms: number,
  seconds: number,
  mode: CountdownMode,
  safeDurationMs: number,
  safeWarnBelow: number | undefined
): Milestones {
  const finished = mode === 'countdown' && safeDurationMs > 0 && seconds === 0
  const lowTime =
    mode === 'countdown' &&
    !finished &&
    safeWarnBelow !== undefined &&
    seconds > 0 &&
    seconds <= safeWarnBelow
  const atInitialMs = mode === 'countdown' ? ms >= safeDurationMs : ms === 0
  const overHour = seconds >= 3600
  return { finished, lowTime, atInitialMs, overHour }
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
  const initialSec = toDisplaySeconds(initialMs, mode)

  const [store] = useState(() => createTickStore(initialMs, mode))
  const [milestones, setMilestones] = useState<Milestones>(() =>
    computeMilestones(initialMs, initialSec, mode, safeDurationMs, safeWarnBelow)
  )
  const [isRunning, setIsRunning] = useValue(
    {
      value: running,
      defaultValue: autoStart,
      onValueChange: onRunningChange,
    },
    false
  )
  const [announcement, setAnnouncement] = useState('')

  const regionName = label ?? (mode === 'countdown' ? 'Countdown' : 'Stopwatch')

  const rootRef = useRef<HTMLDivElement>(null)
  const timeRef = useRef<HTMLTimeElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const primaryBtnRef = useRef<HTMLButtonElement>(null)
  const resetBtnRef = useRef<HTMLButtonElement>(null)
  const msRef = useRef(initialMs)
  const anchorRef = useRef<{ startWall: number; startMs: number } | null>(null)
  const onCompleteRef = useRef(onComplete)
  const onTickRef = useRef(onTick)
  const setRunningRef = useRef(setIsRunning)
  const regionNameRef = useRef(regionName)
  const showHoursRef = useRef(showHours)
  const safeDurationSecRef = useRef(safeDurationSec)
  const safeDurationMsRef = useRef(safeDurationMs)
  const warnedRef = useRef(
    mode === 'countdown' &&
      safeWarnBelow !== undefined &&
      initialSec > 0 &&
      initialSec <= safeWarnBelow
  )
  const completedRef = useRef(false)
  const mountedRef = useRef(false)
  const announceFrameRef = useRef(0)
  const lastAnnouncedRef = useRef('')
  const resetFocusRef = useRef<{ wasPointer: boolean } | null>(null)

  onCompleteRef.current = onComplete
  onTickRef.current = onTick
  setRunningRef.current = setIsRunning
  regionNameRef.current = regionName
  showHoursRef.current = showHours
  safeDurationSecRef.current = safeDurationSec
  safeDurationMsRef.current = safeDurationMs

  function syncDom(nextMs: number, nextSec: number) {
    const timeEl = timeRef.current
    if (timeEl) {
      const hoursVisible =
        showHoursRef.current || safeDurationSecRef.current >= 3600 || nextSec >= 3600
      timeEl.setAttribute('datetime', formatIsoDuration(nextSec))
      timeEl.setAttribute('aria-label', `${regionNameRef.current} ${formatClock(nextSec, hoursVisible)}`)
    }
    const trackEl = trackRef.current
    if (trackEl) {
      const dur = safeDurationMsRef.current
      const fraction = dur > 0 ? clamp(nextMs / dur, 0, 1) : 0
      trackEl.style.setProperty('--ir-countdown-progress', String(fraction))
    }
  }

  function updateMilestones(nextMs: number, nextSec: number, currentMode: CountdownMode) {
    const next = computeMilestones(nextMs, nextSec, currentMode, safeDurationMs, safeWarnBelow)
    setMilestones((prev) => (sameMilestones(prev, next) ? prev : next))
  }

  function announce(message: string) {
    if (typeof window === 'undefined') return
    window.cancelAnimationFrame(announceFrameRef.current)
    announceFrameRef.current = 0
    if (message === lastAnnouncedRef.current) {
      setAnnouncement('')
      announceFrameRef.current = window.requestAnimationFrame(() => {
        announceFrameRef.current = 0
        setAnnouncement(message)
      })
    } else {
      lastAnnouncedRef.current = message
      setAnnouncement(message)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      anchorRef.current = null
      window.cancelAnimationFrame(announceFrameRef.current)
    }
  }, [])

  // Sync cleanly before paint when duration or mode prop changes.
  const prevConfigRef = useRef({ safeDurationMs, mode })
  useBeforePaint(() => {
    const prev = prevConfigRef.current
    if (prev.safeDurationMs !== safeDurationMs || prev.mode !== mode) {
      prevConfigRef.current = { safeDurationMs, mode }
      anchorRef.current = null
      const nextMs = mode === 'countdown' ? safeDurationMs : 0
      const nextSec = toDisplaySeconds(nextMs, mode)
      msRef.current = nextMs
      store.set(nextMs, mode)
      syncDom(nextMs, nextSec)
      updateMilestones(nextMs, nextSec, mode)
      warnedRef.current =
        mode === 'countdown' &&
        safeWarnBelow !== undefined &&
        nextSec > 0 &&
        nextSec <= safeWarnBelow
      completedRef.current = false
    }
  }, [safeDurationMs, mode, safeWarnBelow, store])

  // Keep low-time milestone and warning guard in sync when warnBelow changes dynamically.
  useEffect(() => {
    const curMs = msRef.current
    const curSec = toDisplaySeconds(curMs, mode)
    updateMilestones(curMs, curSec, mode)
    if (safeWarnBelow === undefined || curSec > safeWarnBelow) {
      warnedRef.current = false
    }
  }, [safeWarnBelow, mode, safeDurationMs])

  // Drift-free second-aligned timer that pauses visual ticks when offscreen or in a hidden tab
  // and catches up cleanly on return, re-rendering only the changed digits.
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
    let lastSec = toDisplaySeconds(startMs, mode)
    let onscreen = true
    let tabHidden = typeof document !== 'undefined' ? document.hidden : false

    function currentMs() {
      const anchor = anchorRef.current
      if (!anchor) return msRef.current
      const elapsed = performance.now() - anchor.startWall
      return mode === 'countdown'
        ? Math.max(0, anchor.startMs - elapsed)
        : anchor.startMs + elapsed
    }

    function schedule() {
      window.clearTimeout(timerId)
      timerId = 0
      if (!anchorRef.current) return
      const nowMs = currentMs()

      if (!onscreen || tabHidden) {
        // Never tick every second while offscreen or hidden; only fire a single completion deadline if needed.
        if (mode === 'countdown' && nowMs > 0) {
          timerId = window.setTimeout(sync, Math.ceil(nowMs) + 4)
        } else if (
          mode === 'stopwatch' &&
          safeDurationMs > 0 &&
          !completedRef.current &&
          nowMs < safeDurationMs
        ) {
          timerId = window.setTimeout(sync, Math.ceil(safeDurationMs - nowMs) + 4)
        }
        return
      }

      if (mode === 'countdown') {
        if (nowMs <= 0) {
          sync()
          return
        }
        const rem = nowMs % 1000
        const wait = rem === 0 ? Math.min(1000, nowMs) : rem
        timerId = window.setTimeout(sync, Math.max(16, Math.ceil(wait) + 2))
      } else {
        const wait = 1000 - (nowMs % 1000)
        timerId = window.setTimeout(sync, Math.max(16, Math.ceil(wait) + 2))
      }
    }

    function sync() {
      if (!anchorRef.current) return
      const nextMs = currentMs()
      const nextSec = toDisplaySeconds(nextMs, mode)
      msRef.current = nextMs

      if (mode === 'countdown') {
        if (nextSec !== lastSec || nextMs <= 0) {
          store.set(nextMs, mode)
          syncDom(nextMs, nextSec)
          updateMilestones(nextMs, nextSec, mode)
        }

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
          window.clearTimeout(timerId)
          timerId = 0
          if (!completedRef.current) {
            completedRef.current = true
            respond(timeRef.current, 'pop')
            announce('Countdown finished')
            onCompleteRef.current?.()
          }
          setRunningRef.current(false)
          return
        }
      } else {
        if (nextSec !== lastSec) {
          lastSec = nextSec
          store.set(nextMs, mode)
          syncDom(nextMs, nextSec)
          updateMilestones(nextMs, nextSec, mode)
          onTickRef.current?.(nextSec)
        }

        if (safeDurationMs > 0 && nextMs >= safeDurationMs && !completedRef.current) {
          completedRef.current = true
          store.set(nextMs, mode)
          syncDom(nextMs, nextSec)
          respond(timeRef.current, 'pop')
          announce('Target duration reached')
          onCompleteRef.current?.()
        }
      }

      schedule()
    }

    const onVisibilityChange = () => {
      const nextHidden = document.hidden
      if (nextHidden === tabHidden) return
      tabHidden = nextHidden
      if (!tabHidden && onscreen) sync()
      else schedule()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    let observer: IntersectionObserver | null = null
    const rootNode = rootRef.current
    if (rootNode && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1]
          if (!entry) return
          const nextOnscreen = entry.isIntersecting
          if (nextOnscreen === onscreen) return
          onscreen = nextOnscreen
          if (onscreen && !tabHidden) sync()
          else schedule()
        },
        { threshold: 0 }
      )
      observer.observe(rootNode)
    }

    schedule()

    return () => {
      window.clearTimeout(timerId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      observer?.disconnect()
      const anchor = anchorRef.current
      anchorRef.current = null
      if (!anchor || !mountedRef.current) return
      const elapsed = performance.now() - anchor.startWall
      const snapshot =
        mode === 'countdown'
          ? Math.max(0, anchor.startMs - elapsed)
          : anchor.startMs + elapsed
      const snapSec = toDisplaySeconds(snapshot, mode)
      msRef.current = snapshot
      store.set(snapshot, mode)
      syncDom(snapshot, snapSec)
      updateMilestones(snapshot, snapSec, mode)
    }
  }, [isRunning, mode, safeDurationMs, safeWarnBelow, store])

  const { finished, lowTime, atInitialMs, overHour } = milestones
  const atInitial = !isRunning && atInitialMs
  const useHours = showHours || safeDurationSec >= 3600 || overHour

  const statusKey = finished ? 'finished' : lowTime ? 'low' : 'none'
  const [statusState, setStatusState] = useState({ status: statusKey, changes: 0 })
  if (statusState.status !== statusKey) {
    setStatusState({ status: statusKey, changes: statusState.changes + 1 })
  }

  const [runState, setRunState] = useState({ running: isRunning, changes: 0 })
  if (runState.running !== isRunning) {
    setRunState({ running: isRunning, changes: runState.changes + 1 })
  }

  // Move focus cleanly to Start when Reset disables itself after activation.
  useBeforePaint(() => {
    const intent = resetFocusRef.current
    if (!intent) return
    resetFocusRef.current = null
    if (!atInitial) return
    const target = primaryBtnRef.current
    if (!target || target.disabled) return
    if (intent.wasPointer) fromPointer(target)
    target.focus({ preventScroll: true })
  }, [atInitial])

  const snap = store.getSnapshot()
  const formattedTime = formatClock(snap.seconds, useHours)
  const progressFraction = safeDurationMs > 0 ? clamp(snap.ms / safeDurationMs, 0, 1) : 0
  const renderTrack = showProgress && safeDurationMs > 0
  const canStart = mode === 'stopwatch' || safeDurationMs > 0

  function handleToggleRun() {
    if (!canStart) return

    if (isRunning) {
      let pausedMs = msRef.current
      if (anchorRef.current) {
        const elapsed = performance.now() - anchorRef.current.startWall
        pausedMs =
          mode === 'countdown'
            ? Math.max(0, anchorRef.current.startMs - elapsed)
            : anchorRef.current.startMs + elapsed
        anchorRef.current = null
      }
      const pausedSec = toDisplaySeconds(pausedMs, mode)
      msRef.current = pausedMs
      store.set(pausedMs, mode)
      syncDom(pausedMs, pausedSec)
      updateMilestones(pausedMs, pausedSec, mode)
      setIsRunning(false)
      const hoursVisible = showHours || safeDurationSec >= 3600 || pausedSec >= 3600
      announce(`Paused at ${formatClock(pausedSec, hoursVisible)}`)
      return
    }

    if (mode === 'countdown' && msRef.current <= 0) {
      const nextSec = toDisplaySeconds(safeDurationMs, mode)
      msRef.current = safeDurationMs
      store.set(safeDurationMs, mode)
      syncDom(safeDurationMs, nextSec)
      updateMilestones(safeDurationMs, nextSec, mode)
      warnedRef.current =
        safeWarnBelow !== undefined && nextSec > 0 && nextSec <= safeWarnBelow
      completedRef.current = false
    } else if (
      mode === 'countdown' &&
      safeWarnBelow !== undefined &&
      toDisplaySeconds(msRef.current, mode) <= safeWarnBelow
    ) {
      warnedRef.current = true
    }

    setIsRunning(true)
    announce(mode === 'countdown' ? 'Countdown started' : 'Stopwatch started')
  }

  function handleReset() {
    const resetBtn = resetBtnRef.current
    const doc = resetBtn?.ownerDocument
    if (resetBtn && doc?.activeElement === resetBtn) {
      resetFocusRef.current = { wasPointer: resetBtn.hasAttribute('data-ir-pointer') }
    } else {
      resetFocusRef.current = null
    }

    anchorRef.current = null
    const nextMs = mode === 'countdown' ? safeDurationMs : 0
    const nextSec = toDisplaySeconds(nextMs, mode)
    setIsRunning(false)
    msRef.current = nextMs
    store.set(nextMs, mode)
    syncDom(nextMs, nextSec)
    updateMilestones(nextMs, nextSec, mode)
    warnedRef.current =
      mode === 'countdown' &&
      safeWarnBelow !== undefined &&
      nextSec > 0 &&
      nextSec <= safeWarnBelow
    completedRef.current = false
    const hoursVisible = showHours || safeDurationSec >= 3600 || nextSec >= 3600
    announce(`Reset to ${formatClock(nextSec, hoursVisible)}`)
  }

  const actionLabel = isRunning ? 'Pause' : 'Start'

  return (
    <div
      ref={rootRef}
      className="iris ir-countdown"
      role="group"
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : regionName}
      data-size={size}
      data-mode={mode}
      data-running={isRunning || undefined}
      data-warn={lowTime || undefined}
      data-finished={finished || undefined}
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
              key={`finished-${statusState.changes}`}
              className="ir-countdown-status"
              data-changed={statusState.changes > 0 || undefined}
              data-tone="positive"
            >
              <CircleCheck size={12} aria-hidden="true" />
              <span>Finished</span>
            </span>
          ) : lowTime ? (
            <span
              key={`low-${statusState.changes}`}
              className="ir-countdown-status"
              data-changed={statusState.changes > 0 || undefined}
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
          dateTime={formatIsoDuration(snap.seconds)}
        >
          {useHours && (
            <>
              <ClockPart store={store} select={selectHours} />
              <span aria-hidden="true">:</span>
            </>
          )}
          <ClockPart store={store} select={selectMinTens} />
          <ClockPart store={store} select={selectMinOnes} />
          <span aria-hidden="true">:</span>
          <ClockPart store={store} select={selectSecTens} />
          <ClockPart store={store} select={selectSecOnes} />
        </time>

        {controls && (
          <div className="ir-countdown-controls">
            <button
              ref={primaryBtnRef}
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
                      key={`pause-${runState.changes}`}
                      data-changed={runState.changes > 0 || undefined}
                      size={13}
                    />
                  ) : (
                    <Play
                      key={`play-${runState.changes}`}
                      data-changed={runState.changes > 0 || undefined}
                      size={13}
                    />
                  )}
                </span>
                <span className="ir-countdown-btn-text">
                  <span className="ir-countdown-btn-sizer" aria-hidden="true">
                    Pause
                  </span>
                  <span className="ir-countdown-btn-sizer" aria-hidden="true">
                    Start
                  </span>
                  <span
                    key={`${actionLabel}-${runState.changes}`}
                    className="ir-countdown-btn-label"
                    data-changed={runState.changes > 0 || undefined}
                  >
                    {actionLabel}
                  </span>
                </span>
              </span>
            </button>

            <button
              ref={resetBtnRef}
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
          ref={trackRef}
          className="ir-countdown-track"
          aria-hidden="true"
          style={{ '--ir-countdown-progress': progressFraction } as CSSProperties}
        >
          <span className="ir-countdown-fill" />
        </div>
      )}

      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </div>
  )
}
