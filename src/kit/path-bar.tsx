import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import * as M from 'radix-ui/dropdown-menu'
import Check from 'lucide-react/icons/check'
import ChevronDown from 'lucide-react/icons/chevron-down'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Copy from 'lucide-react/icons/copy'
import Pencil from 'lucide-react/icons/pencil'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import type { ControlSize } from './shared'

export interface PathBarSibling {
  id: string
  label: string
  icon?: ReactNode
  disabled?: boolean
}

export interface PathBarSegment {
  id: string
  label: string
  icon?: ReactNode
  siblings?: readonly PathBarSibling[]
  disabled?: boolean
}

export interface PathBarProps {
  label?: string
  segments: readonly PathBarSegment[]
  /** Called when a breadcrumb segment is activated. */
  onSelect?: (segment: PathBarSegment, index: number) => void
  /** Called when a sibling is chosen from a segment's dropdown menu. */
  onSelectSibling?: (sibling: PathBarSibling, segment: PathBarSegment, index: number) => void
  /** Allow switching into raw path text editing. */
  editable?: boolean
  /** Separator used when formatting the raw path string. Defaults to `'/'`. */
  separator?: string
  /** Explicit raw path string for editing and copying. Defaults to joining segment labels with `separator`. */
  rawPath?: string
  /** Called when an edited path is submitted with Enter or the confirm button. */
  onPathSubmit?: (path: string) => void
  /** Show a button to copy the current path to the clipboard. */
  copyable?: boolean
  /** Called after the path is copied. */
  onCopy?: (path: string) => void
  /** Placeholder shown inside the raw path editor when empty. */
  placeholder?: string
  /** Control height: `'small'` (32 px) or `'medium'` (40 px). Defaults to `'small'`. */
  size?: ControlSize
  disabled?: boolean
}

function finishEntry(event: { currentTarget: HTMLDivElement }) {
  const panel = event.currentTarget
  if (!panel.hasAttribute('data-interacting')) panel.dataset.interacting = ''
}

function preserveNewFocus(event: Event) {
  const panel = event.target
  if (!(panel instanceof HTMLElement)) return
  const { activeElement, body } = panel.ownerDocument
  if (activeElement && activeElement !== body && !panel.contains(activeElement)) event.preventDefault()
}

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

function prefersReducedMotion(el: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (el?.closest('[data-motion="reduced"]') || document.documentElement.dataset.motion === 'reduced') {
    return true
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function scrollChildIntoView(scroller: HTMLElement, target: HTMLElement, smooth: boolean) {
  if (scroller.scrollWidth <= scroller.clientWidth) return
  const sRect = scroller.getBoundingClientRect()
  const tRect = target.getBoundingClientRect()
  const pad = 4
  let delta = 0
  if (tRect.left < sRect.left + pad) {
    delta = tRect.left - (sRect.left + pad)
  } else if (tRect.right > sRect.right - pad) {
    delta = tRect.right - (sRect.right - pad)
  }
  if (Math.abs(delta) < 1) return
  scroller.scrollBy({
    left: delta,
    behavior: smooth && !prefersReducedMotion(scroller) ? 'smooth' : 'auto',
  })
}

export function PathBar({
  label = 'Path',
  segments = [],
  onSelect,
  onSelectSibling,
  editable = false,
  separator = '/',
  rawPath,
  onPathSubmit,
  copyable = false,
  onCopy,
  placeholder = 'Enter path…',
  size = 'small',
  disabled = false,
}: PathBarProps) {
  const baseId = useId()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [overflow, setOverflow] = useState({ start: false, end: false })

  const rootRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const editBtnRef = useRef<HTMLButtonElement>(null)
  const copyBtnRef = useRef<HTMLButtonElement>(null)
  const copyTimerRef = useRef(0)
  const pendingFocusRef = useRef<'edit' | 'last' | null>(null)
  const composingRef = useRef(false)
  const lastAnnouncementRef = useRef('')
  const overflowRef = useRef({ start: false, end: false })
  const hasMountedRef = useRef(false)

  const effectivePath = rawPath ?? segments.map((seg) => seg.label).join(separator)
  const segmentSignature = segments.map((seg) => seg.id + '\0' + seg.label).join('|')

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  useEffect(() => () => window.clearTimeout(copyTimerRef.current), [])

  useEffect(() => {
    if (disabled && editing) setEditing(false)
    if (disabled && openMenu !== null) setOpenMenu(null)
  }, [disabled, editing, openMenu])

  // Keep overflow fade flags synchronized with track scroll and width (rAF-coalesced).
  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track || editing) {
      if (overflowRef.current.start || overflowRef.current.end) {
        overflowRef.current = { start: false, end: false }
        setOverflow({ start: false, end: false })
      }
      return
    }
    let maxScroll = Math.max(0, track.scrollWidth - track.clientWidth)
    let rafId = 0

    const updateFlags = () => {
      rafId = 0
      if (maxScroll <= 1) {
        if (overflowRef.current.start || overflowRef.current.end) {
          overflowRef.current = { start: false, end: false }
          setOverflow({ start: false, end: false })
        }
        return
      }
      const pos = Math.abs(track.scrollLeft)
      const start = pos > 2
      const end = maxScroll - pos > 2
      if (overflowRef.current.start !== start || overflowRef.current.end !== end) {
        overflowRef.current = { start, end }
        setOverflow({ start, end })
      }
    }

    const measureAndSync = () => {
      maxScroll = Math.max(0, track.scrollWidth - track.clientWidth)
      updateFlags()
    }

    const onScroll = () => {
      if (rafId === 0) rafId = window.requestAnimationFrame(updateFlags)
    }

    const onWheel = (event: WheelEvent) => {
      if (maxScroll <= 1) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      const before = track.scrollLeft
      track.scrollLeft += event.deltaY
      if (track.scrollLeft !== before) event.preventDefault()
    }

    measureAndSync()
    const observer = new ResizeObserver(measureAndSync)
    observer.observe(track)
    track.addEventListener('scroll', onScroll, { passive: true })
    track.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      track.removeEventListener('scroll', onScroll)
      track.removeEventListener('wheel', onWheel)
    }
  }, [editing, segmentSignature])

  // Scroll the current leaf segment into view whenever the path changes.
  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track || editing) return
    const smooth = hasMountedRef.current
    hasMountedRef.current = true
    const max = track.scrollWidth - track.clientWidth
    if (max <= 1) return
    const rtl = track.matches(':dir(rtl)')
    track.scrollTo({
      left: rtl ? -max : max,
      behavior: smooth && !prefersReducedMotion(track) ? 'smooth' : 'auto',
    })
  }, [segmentSignature, editing])

  // Focus & select the raw input when entering edit mode, or restore focus on exit.
  useLayoutEffect(() => {
    if (editing) {
      const input = inputRef.current
      if (input) {
        input.focus({ preventScroll: true })
        input.select()
      }
      return
    }
    const target = pendingFocusRef.current
    pendingFocusRef.current = null
    if (!target) return
    if (target === 'edit' && editBtnRef.current && !editBtnRef.current.disabled) {
      editBtnRef.current.focus({ preventScroll: true })
      return
    }
    const navButtons = trackRef.current?.querySelectorAll<HTMLButtonElement>(
      'button.ir-path-bar-segment:enabled'
    )
    navButtons?.[navButtons.length - 1]?.focus({ preventScroll: true })
  }, [editing])

  function enterEdit() {
    if (!editable || disabled) return
    setOpenMenu(null)
    setDraft(effectivePath)
    setEditing(true)
  }

  function cancelEdit(restore: 'edit' | 'last' | null = 'edit') {
    pendingFocusRef.current = restore
    setEditing(false)
  }

  function commitEdit() {
    const trimmed = draft.trim()
    if (!trimmed) {
      respond(rootRef.current, 'refuse')
      announce('Path cannot be empty')
      inputRef.current?.focus({ preventScroll: true })
      return
    }
    pendingFocusRef.current = 'edit'
    setEditing(false)
    onPathSubmit?.(trimmed)
    announce(`Path set to ${trimmed}`)
  }

  function handleTrackClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (!editable || disabled) return
    const target = event.target
    if (!(target instanceof Node) || !event.currentTarget.contains(target)) return
    if (target instanceof Element && target.closest('button, .ir-path-bar-list')) return
    enterEdit()
  }

  async function handleCopy() {
    if (disabled || !effectivePath) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(effectivePath)
      }
    } catch {
      // Clipboard write may be denied in restricted contexts; still notify caller.
    }
    onCopy?.(effectivePath)
    setCopied(true)
    announce('Path copied')
    respond(copyBtnRef.current, 'pop')
    window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600)
  }

  function handleNavKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'F2' && editable && !disabled) {
      event.preventDefault()
      enterEdit()
      return
    }
    const target = event.target as HTMLElement | null
    if (!target) return

    if (event.key === 'ArrowDown' && target.matches('.ir-path-bar-segment')) {
      const segKey = target.dataset.segKey
      if (segKey && target.dataset.hasSiblings === 'true') {
        event.preventDefault()
        setOpenMenu(segKey)
      }
      return
    }

    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const track = trackRef.current
    if (!track) return
    const stops = Array.from(
      track.querySelectorAll<HTMLButtonElement>(
        'button.ir-path-bar-segment:enabled, button.ir-path-bar-sibling-trigger:enabled'
      )
    )
    const index = stops.indexOf(target as HTMLButtonElement)
    if (index < 0 || stops.length < 2) return
    event.preventDefault()
    const rtl = track.matches(':dir(rtl)')
    const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
    const next =
      event.key === 'Home'
        ? stops[0]
        : event.key === 'End'
          ? stops[stops.length - 1]
          : stops[(index + step + stops.length) % stops.length]
    next.focus({ preventScroll: true })
    scrollChildIntoView(track, next, false)
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commitEdit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancelEdit('edit')
    }
  }

  return (
    <div
      ref={rootRef}
      className="iris ir-path-bar"
      data-size={size}
      data-editing={editing ? 'true' : undefined}
      data-editable={editable ? 'true' : undefined}
      data-disabled={disabled ? 'true' : undefined}
      aria-disabled={disabled || undefined}
    >
      <span className="ir-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>

      {editing ? (
        <div
          className="ir-path-bar-editor"
          onBlur={(event) => {
            const next = event.relatedTarget
            if (next instanceof Node && rootRef.current?.contains(next)) return
            cancelEdit(null)
          }}
        >
          <input
            ref={inputRef}
            id={`${baseId}-input`}
            type="text"
            className="ir-path-bar-input"
            aria-label={label}
            value={draft}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            disabled={disabled}
            onCompositionStart={() => {
              composingRef.current = true
            }}
            onCompositionEnd={() => {
              composingRef.current = false
            }}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          <div className="ir-path-bar-actions">
            <button
              type="button"
              {...pressFeedback}
              className="ir-path-bar-btn"
              aria-label="Confirm path"
              onMouseDown={(event) => event.preventDefault()}
              onClick={commitEdit}
            >
              <span>
                <Check size={14} aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              {...pressFeedback}
              className="ir-path-bar-btn"
              aria-label="Cancel editing"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => cancelEdit('edit')}
            >
              <span>
                <X size={14} aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            ref={trackRef}
            className="ir-path-bar-track"
            data-overflow-start={overflow.start ? 'true' : undefined}
            data-overflow-end={overflow.end ? 'true' : undefined}
            onClick={handleTrackClick}
          >
            <nav className="ir-path-bar-nav" aria-label={label} onKeyDown={handleNavKeyDown}>
              <ol className="ir-path-bar-list">
                {segments.map((segment, index) => {
                  const isCurrent = index === segments.length - 1
                  const segKey = `${segment.id}-${index}`
                  const hasSiblings = Boolean(segment.siblings && segment.siblings.length > 0)
                  const siblingsHaveIcons = hasSiblings && segment.siblings!.some((item) => item.icon)
                  const segDisabled = disabled || Boolean(segment.disabled)

                  return (
                    <li
                      key={segKey}
                      className="ir-path-bar-item"
                      data-current={isCurrent ? 'true' : undefined}
                    >
                      {index > 0 && (
                        <ChevronRight
                          size={13}
                          className="ir-path-bar-sep"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className="ir-path-bar-group"
                        data-has-siblings={hasSiblings ? 'true' : undefined}
                      >
                        <button
                          type="button"
                          {...(segDisabled ? {} : pressFeedback)}
                          className="ir-path-bar-segment"
                          data-seg-key={segKey}
                          data-has-siblings={hasSiblings ? 'true' : undefined}
                          disabled={segDisabled}
                          title={segment.label}
                          aria-current={isCurrent ? 'location' : undefined}
                          onClick={() => {
                            if (segDisabled) return
                            onSelect?.(segment, index)
                          }}
                        >
                          <span className="ir-path-bar-segment-inner">
                            {segment.icon && (
                              <span className="ir-path-bar-icon" aria-hidden="true">
                                {segment.icon}
                              </span>
                            )}
                            <span className="ir-path-bar-label">{segment.label}</span>
                          </span>
                        </button>
                        {hasSiblings && (
                          <M.Root
                            modal={false}
                            open={openMenu === segKey}
                            onOpenChange={(next) => setOpenMenu(next ? segKey : null)}
                          >
                            <M.Trigger asChild>
                              <button
                                type="button"
                                {...(segDisabled ? {} : pressFeedback)}
                                className="ir-path-bar-sibling-trigger"
                                disabled={segDisabled}
                                aria-label={`Switch ${segment.label}`}
                              >
                                <span aria-hidden="true">
                                  <ChevronDown size={12} />
                                </span>
                              </button>
                            </M.Trigger>
                            <M.Portal>
                              <M.Content
                                ref={(node) => applyScopedContext(node, rootRef.current)}
                                className="iris ir-float ir-dropdown ir-path-bar-menu"
                                aria-label={`Siblings of ${segment.label}`}
                                align="start"
                                sideOffset={6}
                                collisionPadding={16}
                                onPointerDownCapture={finishEntry}
                                onKeyDownCapture={finishEntry}
                                onInputCapture={finishEntry}
                                onCloseAutoFocus={preserveNewFocus}
                              >
                                {segment.siblings!.map((sibling) => {
                                  const isMatch =
                                    sibling.id === segment.id || sibling.label === segment.label
                                  return (
                                    <M.Item
                                      key={sibling.id}
                                      {...pressFeedback}
                                      className="ir-option"
                                      textValue={sibling.label}
                                      disabled={sibling.disabled}
                                      onSelect={() => onSelectSibling?.(sibling, segment, index)}
                                    >
                                      {siblingsHaveIcons && (
                                        <span className="ir-option-icon" aria-hidden="true">
                                          {sibling.icon}
                                        </span>
                                      )}
                                      <span className="ir-option-name">{sibling.label}</span>
                                      {isMatch && (
                                        <span className="ir-mark" aria-hidden="true">
                                          <Check size={14} />
                                        </span>
                                      )}
                                    </M.Item>
                                  )
                                })}
                              </M.Content>
                            </M.Portal>
                          </M.Root>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ol>
            </nav>
          </div>

          {(editable || copyable) && (
            <div className="ir-path-bar-actions">
              {editable && (
                <button
                  ref={editBtnRef}
                  type="button"
                  {...(disabled ? {} : pressFeedback)}
                  className="ir-path-bar-btn"
                  disabled={disabled}
                  aria-label="Edit path"
                  title="Edit path"
                  onClick={enterEdit}
                >
                  <span>
                    <Pencil size={13} aria-hidden="true" />
                  </span>
                </button>
              )}
              {copyable && (
                <button
                  ref={copyBtnRef}
                  type="button"
                  {...(disabled ? {} : pressFeedback)}
                  className="ir-path-bar-btn"
                  disabled={disabled || !effectivePath}
                  aria-label={copied ? 'Path copied' : 'Copy path'}
                  title={copied ? 'Copied' : 'Copy path'}
                  onClick={handleCopy}
                >
                  <span key={copied ? 'copied' : 'copy'} className="ir-change">
                    {copied ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={13} aria-hidden="true" />
                    )}
                  </span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
