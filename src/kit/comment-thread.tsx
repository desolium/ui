import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react'
import ArrowUp from 'lucide-react/icons/arrow-up'
import CircleAlert from 'lucide-react/icons/circle-alert'
import LoaderCircle from 'lucide-react/icons/loader-circle'
import Pencil from 'lucide-react/icons/pencil'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import Trash2 from 'lucide-react/icons/trash-2'
import { fromPointer, pressFeedback } from './press'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface CommentThreadItem {
  id: string
  author: string
  time: string
  body: string
  edited?: boolean
  own?: boolean
  pending?: boolean
  failed?: boolean
}

export interface CommentThreadProps {
  label: string
  comments: readonly CommentThreadItem[]
  onSubmit: (body: string) => void | Promise<unknown>
  onEdit?: (id: string, body: string) => void | Promise<unknown>
  onDelete?: (id: string) => void | Promise<unknown>
  placeholder?: string
  disabled?: boolean
}

interface AutoSizeState {
  line: number
  pad: number
  width: number
  height: number
  overflow: boolean
  lastText: string | null
}

function createAutoSizeState(): AutoSizeState {
  return { line: 0, pad: 0, width: -1, height: 0, overflow: false, lastText: null }
}

function syncTextareaHeight(
  el: HTMLTextAreaElement | null,
  valueText: string,
  maxRows: number,
  state: AutoSizeState,
  forceMeasure = false
): boolean {
  if (!el) return false
  const width = el.clientWidth
  if (state.line === 0 || forceMeasure || state.width !== width) {
    const style = getComputedStyle(el)
    state.line = parseFloat(style.lineHeight) || 18
    state.pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
    state.width = width
  }
  const minHeight = state.line + state.pad
  const maxHeight = state.line * maxRows + state.pad
  let needed: number
  let resetToAuto = false
  let savedScrollTop = 0

  if (valueText === '') {
    needed = minHeight
  } else if (
    !forceMeasure &&
    state.height > 0 &&
    (state.height <= minHeight || el.scrollHeight > state.height + 1)
  ) {
    needed = el.scrollHeight
  } else {
    savedScrollTop = el.scrollTop
    el.style.height = 'auto'
    resetToAuto = true
    needed = el.scrollHeight
  }

  const next = Math.min(maxHeight, Math.max(minHeight, needed))
  const heightChanged = state.height !== next
  if (resetToAuto || heightChanged) {
    el.style.height = next + 'px'
    state.height = next
  }
  const nextOverflow = needed > maxHeight + 1
  if (nextOverflow !== state.overflow || state.lastText === null) {
    el.style.overflowY = nextOverflow ? 'auto' : 'hidden'
    state.overflow = nextOverflow
  }
  if (resetToAuto && nextOverflow) el.scrollTop = savedScrollTop
  state.lastText = valueText
  return heightChanged
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toUpperCase() || '?'
  )
}

function prefersReducedMotion(element: HTMLElement | null) {
  if (typeof window === 'undefined') return true
  if (element?.closest('[data-motion="reduced"]')) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return value != null && typeof (value as PromiseLike<unknown>).then === 'function'
}

const CommentComposer = memo(function CommentComposer({
  label,
  placeholder,
  disabled,
  composerRef,
  onSubmit,
  onBeforeSubmit,
  onSubmitFailed,
  onAnnounce,
}: {
  label: string
  placeholder: string
  disabled: boolean
  composerRef: RefObject<HTMLTextAreaElement | null>
  onSubmit: (body: string) => void | Promise<unknown>
  onBeforeSubmit: () => void
  onSubmitFailed: () => void
  onAnnounce: (message: string) => void
}) {
  const [draft, setDraft] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const composingRef = useRef(false)
  const mountedRef = useRef(true)
  const heightStateRef = useRef<AutoSizeState>(createAutoSizeState())

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const el = composerRef.current
    if (!el) return
    const state = heightStateRef.current
    if (state.lastText === draft && state.width === el.clientWidth) return
    syncTextareaHeight(el, draft, 4, state, false)
  }, [composerRef, draft])

  useEffect(() => {
    const el = composerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const state = heightStateRef.current
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === state.width) return
      syncTextareaHeight(el, el.value, 4, state, true)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [composerRef])

  const canSend = !disabled && !submitting && draft.trim().length > 0

  async function handleSubmit() {
    const trimmed = draft.trim()
    if (disabled || submitting || !trimmed || !onSubmit) return
    setSubmitError(null)
    onBeforeSubmit()
    composerRef.current?.focus({ preventScroll: true })

    try {
      const result = onSubmit(trimmed)
      if (isPromiseLike(result)) {
        setSubmitting(true)
        await result
        if (!mountedRef.current) return
        setSubmitting(false)
      }
      setDraft('')
      setSubmitError(null)
      onAnnounce('Comment sent.')
      composerRef.current?.focus({ preventScroll: true })
    } catch (error) {
      if (!mountedRef.current) return
      onSubmitFailed()
      setSubmitting(false)
      const message = error instanceof Error && error.message ? error.message : 'Could not send comment.'
      setSubmitError(message)
      onAnnounce(message)
    }
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  function focusComposer(e: MouseEvent<HTMLDivElement>) {
    if (disabled) return
    if (e.target instanceof Element && e.target.closest('button')) return
    composerRef.current?.focus()
  }

  return (
    <div className="ir-comment-thread-composer">
      <div
        className="ir-comment-thread-field"
        data-disabled={disabled || undefined}
        data-error={Boolean(submitError) || undefined}
        onClick={focusComposer}
      >
        <textarea
          ref={composerRef}
          className="ir-comment-thread-input"
          aria-label={`Add a comment to ${label}`}
          aria-busy={submitting || undefined}
          placeholder={placeholder}
          rows={1}
          disabled={disabled}
          readOnly={submitting}
          value={draft}
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={() => {
            composingRef.current = false
          }}
          onChange={(e) => {
            const next = e.target.value
            setDraft(next)
            if (!next.trim() && submitError) setSubmitError(null)
            syncTextareaHeight(e.target, next, 4, heightStateRef.current, false)
          }}
          onKeyDown={handleComposerKeyDown}
        />
        <button
          {...pressFeedback}
          type="button"
          className="ir-comment-thread-send"
          aria-label={submitting ? 'Sending comment' : 'Send comment'}
          aria-busy={submitting || undefined}
          title="Send (Cmd/Ctrl+Enter)"
          disabled={!canSend}
          onClick={() => void handleSubmit()}
        >
          <span
            key={submitting ? 'sending' : 'send'}
            className="ir-comment-thread-send-icon ir-change"
          >
            {submitting ? (
              <LoaderCircle size={14} className="ir-comment-thread-spin" aria-hidden />
            ) : (
              <ArrowUp size={15} aria-hidden />
            )}
          </span>
        </button>
      </div>
      {submitError && (
        <div className="ir-comment-thread-error" role="alert">
          <span className="ir-comment-thread-error-text">
            <CircleAlert size={13} aria-hidden />
            <span>{submitError}</span>
          </span>
          <button
            {...pressFeedback}
            type="button"
            className="ir-comment-thread-retry"
            disabled={disabled || submitting || !draft.trim()}
            onClick={() => void handleSubmit()}
          >
            <span className="ir-contact">
              <RotateCcw size={12} aria-hidden />
              Retry
            </span>
          </button>
        </div>
      )}
    </div>
  )
})

const CommentRow = memo(function CommentRow({
  comment,
  index,
  disabled,
  canEdit,
  canDelete,
  isEditing,
  editSaving,
  editError,
  isConfirming,
  isDeleting,
  deleteError,
  cancelDeleteRef,
  onRegisterItem,
  onRegisterEditTrigger,
  onRegisterDeleteTrigger,
  onReveal,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onStartDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  comment: CommentThreadItem
  index: number
  disabled: boolean
  canEdit: boolean
  canDelete: boolean
  isEditing: boolean
  editSaving: boolean
  editError: string | null
  isConfirming: boolean
  isDeleting: boolean
  deleteError: string | null
  cancelDeleteRef: RefObject<HTMLButtonElement | null>
  onRegisterItem: (id: string, node: HTMLLIElement | null) => void
  onRegisterEditTrigger: (id: string, node: HTMLButtonElement | null) => void
  onRegisterDeleteTrigger: (id: string, node: HTMLButtonElement | null) => void
  onReveal: (id: string) => void
  onStartEdit: (comment: CommentThreadItem) => void
  onCancelEdit: (fromMouse?: boolean) => void
  onSaveEdit: (id: string, body: string, fromMouse?: boolean) => void
  onStartDelete: (id: string) => void
  onCancelDelete: (fromMouse?: boolean) => void
  onConfirmDelete: (id: string, index: number, fromMouse?: boolean) => void
}) {
  const [editDraft, setEditDraft] = useState(comment.body)
  const editFieldRef = useRef<HTMLTextAreaElement>(null)
  const editComposingRef = useRef(false)
  const heightStateRef = useRef<AutoSizeState>(createAutoSizeState())

  const initials = useMemo(() => getInitials(comment.author), [comment.author])

  const setItemRef = useCallback(
    (node: HTMLLIElement | null) => onRegisterItem(comment.id, node),
    [comment.id, onRegisterItem]
  )
  const setEditTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => onRegisterEditTrigger(comment.id, node),
    [comment.id, onRegisterEditTrigger]
  )
  const setDeleteTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => onRegisterDeleteTrigger(comment.id, node),
    [comment.id, onRegisterDeleteTrigger]
  )

  useBeforePaint(() => {
    if (!isEditing) return
    setEditDraft(comment.body)
    heightStateRef.current = createAutoSizeState()
    const el = editFieldRef.current
    if (!el) return
    el.value = comment.body
    syncTextareaHeight(el, comment.body, 5, heightStateRef.current, true)
    onReveal(comment.id)
    el.focus({ preventScroll: true })
    const end = el.value.length
    el.setSelectionRange(end, end)
  }, [isEditing])

  useEffect(() => {
    const el = editFieldRef.current
    if (!isEditing || !el || typeof ResizeObserver === 'undefined') return
    const state = heightStateRef.current
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === state.width) return
      syncTextareaHeight(el, el.value, 5, state, true)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isEditing])

  function handleEditKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing || editComposingRef.current || e.keyCode === 229) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey) {
      e.preventDefault()
      onSaveEdit(comment.id, editDraft)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onCancelEdit()
    }
  }

  const canManage = Boolean(comment.own) && !disabled && !comment.pending && (canEdit || canDelete)

  return (
    <li
      ref={setItemRef}
      tabIndex={-1}
      className="ir-comment-thread-item"
      data-own={comment.own || undefined}
      data-pending={comment.pending || undefined}
      data-failed={comment.failed || undefined}
    >
      <span className="ir-comment-thread-avatar" aria-hidden="true">
        {initials}
      </span>
      <div className="ir-comment-thread-main">
        <div className="ir-comment-thread-meta">
          <div className="ir-comment-thread-heading">
            <span className="ir-comment-thread-author">{comment.author}</span>
            <span className="ir-comment-thread-time">{comment.time}</span>
            {comment.edited && <span className="ir-comment-thread-edited">Edited</span>}
            {comment.pending && (
              <span className="ir-comment-thread-status" data-status="pending">
                <LoaderCircle size={11} className="ir-comment-thread-spin" aria-hidden />
                Sending
              </span>
            )}
            {comment.failed && (
              <span className="ir-comment-thread-status" data-status="failed">
                <CircleAlert size={11} aria-hidden />
                Failed
              </span>
            )}
          </div>
          {canManage && !isEditing && !isConfirming && (
            <div className="ir-comment-thread-actions">
              {canEdit && (
                <button
                  {...pressFeedback}
                  ref={setEditTriggerRef}
                  type="button"
                  className="ir-comment-thread-icon-btn"
                  aria-label={`Edit comment by ${comment.author}`}
                  onClick={() => onStartEdit(comment)}
                >
                  <Pencil size={13} aria-hidden />
                </button>
              )}
              {canDelete && (
                <button
                  {...pressFeedback}
                  ref={setDeleteTriggerRef}
                  type="button"
                  className="ir-comment-thread-icon-btn"
                  aria-label={`Delete comment by ${comment.author}`}
                  onClick={() => onStartDelete(comment.id)}
                >
                  <Trash2 size={13} aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>

        {isEditing ? (
          <div className="ir-comment-thread-edit">
            <div
              className="ir-comment-thread-field"
              data-edit="true"
              data-disabled={disabled || undefined}
              data-error={Boolean(editError) || undefined}
            >
              <textarea
                ref={editFieldRef}
                className="ir-comment-thread-input"
                aria-label="Edit comment"
                rows={1}
                value={editDraft}
                readOnly={editSaving}
                disabled={disabled}
                onCompositionStart={() => {
                  editComposingRef.current = true
                }}
                onCompositionEnd={() => {
                  editComposingRef.current = false
                }}
                onChange={(e) => {
                  const next = e.target.value
                  setEditDraft(next)
                  if (syncTextareaHeight(e.target, next, 5, heightStateRef.current, false)) {
                    onReveal(comment.id)
                  }
                }}
                onKeyDown={handleEditKeyDown}
              />
            </div>
            <div className="ir-comment-thread-edit-bar">
              {editError && (
                <span className="ir-comment-thread-error-text" role="alert">
                  <CircleAlert size={12} aria-hidden />
                  {editError}
                </span>
              )}
              <div className="ir-comment-thread-edit-actions">
                <button
                  {...pressFeedback}
                  type="button"
                  className="ir-comment-thread-btn"
                  disabled={editSaving}
                  onClick={(e) => onCancelEdit(e.detail > 0)}
                >
                  <span className="ir-contact">Cancel</span>
                </button>
                <button
                  {...pressFeedback}
                  type="button"
                  className="ir-comment-thread-btn"
                  data-tone="primary"
                  disabled={editSaving || !editDraft.trim()}
                  onClick={(e) => onSaveEdit(comment.id, editDraft, e.detail > 0)}
                >
                  <span className="ir-contact">
                    {editSaving ? 'Saving…' : editError ? 'Retry' : 'Save'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="ir-comment-thread-body">{comment.body}</p>
        )}

        {isConfirming && (
          <div
            className="ir-comment-thread-confirm"
            role="group"
            aria-label={`Confirm deleting comment by ${comment.author}`}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                onCancelDelete()
              }
            }}
          >
            <span
              className="ir-comment-thread-confirm-copy"
              data-error={Boolean(deleteError) || undefined}
              role={deleteError ? 'alert' : undefined}
            >
              {deleteError && <CircleAlert size={12} aria-hidden />}
              {deleteError ?? 'Delete comment?'}
            </span>
            <div className="ir-comment-thread-confirm-actions">
              <button
                {...pressFeedback}
                ref={cancelDeleteRef}
                type="button"
                className="ir-comment-thread-btn"
                disabled={isDeleting}
                onClick={(e) => onCancelDelete(e.detail > 0)}
              >
                <span className="ir-contact">Cancel</span>
              </button>
              <button
                {...pressFeedback}
                type="button"
                className="ir-comment-thread-btn"
                data-tone="primary"
                disabled={isDeleting}
                onClick={(e) => onConfirmDelete(comment.id, index, e.detail > 0)}
              >
                <span className="ir-contact">
                  {isDeleting ? 'Deleting…' : deleteError ? 'Retry' : 'Delete'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
})

export function CommentThread({
  label,
  comments = [],
  onSubmit,
  onEdit,
  onDelete,
  placeholder = 'Add a comment…',
  disabled = false,
}: CommentThreadProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const rootRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const editTriggerRefs = useRef(new Map<string, HTMLButtonElement>())
  const deleteTriggerRefs = useRef(new Map<string, HTMLButtonElement>())
  const mountedRef = useRef(true)
  const pendingScrollRef = useRef(false)
  const lastKnownIdRef = useRef<string | null>(comments.at(-1)?.id ?? null)
  const pendingDeleteFocusRef = useRef<{ removedId: string; nextId: string | null; fromMouse: boolean } | null>(null)
  const returnFocusRef = useRef<{ kind: 'edit' | 'delete'; id: string; fromMouse: boolean } | null>(null)
  const lastAnnouncementRef = useRef('')

  const announce = useCallback((message: string) => {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const revealItem = useCallback((id: string) => {
    const container = scrollRef.current
    const item = itemRefs.current.get(id)
    if (!container || !item) return
    const top = item.offsetTop
    const bottom = top + item.offsetHeight
    if (bottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = bottom - container.clientHeight
    } else if (top < container.scrollTop) {
      container.scrollTop = top
    }
  }, [])

  useBeforePaint(() => {
    if (!confirmDeleteId) return
    revealItem(confirmDeleteId)
    cancelDeleteRef.current?.focus({ preventScroll: true })
  }, [confirmDeleteId, revealItem])

  useEffect(() => {
    if (editingId || confirmDeleteId) return
    const target = returnFocusRef.current
    if (!target) return
    returnFocusRef.current = null
    const map = target.kind === 'edit' ? editTriggerRefs.current : deleteTriggerRefs.current
    const focusEl = map.get(target.id) ?? itemRefs.current.get(target.id)
    if (focusEl) {
      if (target.fromMouse) fromPointer(focusEl)
      focusEl.focus({ preventScroll: true })
    }
  }, [editingId, confirmDeleteId])

  useEffect(() => {
    if (!disabled) return
    setEditingId(null)
    setEditError(null)
    setConfirmDeleteId(null)
    setDeleteError(null)
  }, [disabled])

  useEffect(() => {
    if (editingId && !comments.some((c) => c.id === editingId)) {
      setEditingId(null)
      setEditError(null)
    }
    if (confirmDeleteId && !comments.some((c) => c.id === confirmDeleteId)) {
      setConfirmDeleteId(null)
      setDeleteError(null)
    }

    const pendingDelete = pendingDeleteFocusRef.current
    if (pendingDelete && !comments.some((c) => c.id === pendingDelete.removedId)) {
      pendingDeleteFocusRef.current = null
      const nextEl = pendingDelete.nextId ? itemRefs.current.get(pendingDelete.nextId) : undefined
      if (nextEl) {
        if (pendingDelete.fromMouse) fromPointer(nextEl)
        nextEl.focus({ preventScroll: true })
      } else {
        composerRef.current?.focus({ preventScroll: true })
      }
    }

    const lastId = comments.at(-1)?.id ?? null
    if (pendingScrollRef.current && lastId !== null && lastId !== lastKnownIdRef.current) {
      pendingScrollRef.current = false
      const container = scrollRef.current
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: prefersReducedMotion(rootRef.current) ? 'auto' : 'smooth',
        })
      }
    }
    lastKnownIdRef.current = lastId
  }, [comments, editingId, confirmDeleteId])

  const registerItem = useCallback((id: string, node: HTMLLIElement | null) => {
    if (node) itemRefs.current.set(id, node)
    else itemRefs.current.delete(id)
  }, [])

  const registerEditTrigger = useCallback((id: string, node: HTMLButtonElement | null) => {
    if (node) editTriggerRefs.current.set(id, node)
    else editTriggerRefs.current.delete(id)
  }, [])

  const registerDeleteTrigger = useCallback((id: string, node: HTMLButtonElement | null) => {
    if (node) deleteTriggerRefs.current.set(id, node)
    else deleteTriggerRefs.current.delete(id)
  }, [])

  const handleBeforeSubmit = useCallback(() => {
    pendingScrollRef.current = true
  }, [])

  const handleSubmitFailed = useCallback(() => {
    pendingScrollRef.current = false
  }, [])

  const stateRef = useRef({
    disabled,
    editSaving,
    deletingId,
    editingId,
    confirmDeleteId,
    comments,
    onEdit,
    onDelete,
  })
  stateRef.current = {
    disabled,
    editSaving,
    deletingId,
    editingId,
    confirmDeleteId,
    comments,
    onEdit,
    onDelete,
  }

  const startEdit = useCallback((comment: CommentThreadItem) => {
    const s = stateRef.current
    if (s.disabled || comment.pending || s.editSaving || s.deletingId || !s.onEdit) return
    setConfirmDeleteId(null)
    setDeleteError(null)
    setEditError(null)
    setEditingId(comment.id)
  }, [])

  const cancelEdit = useCallback((fromMouse = false) => {
    const s = stateRef.current
    if (s.editSaving) return
    if (s.editingId) returnFocusRef.current = { kind: 'edit', id: s.editingId, fromMouse }
    setEditingId(null)
    setEditError(null)
  }, [])

  const saveEdit = useCallback(
    (id: string, body: string, fromMouse = false) => {
      const s = stateRef.current
      const trimmed = body.trim()
      if (s.disabled || s.editSaving || !trimmed || !s.onEdit) return
      setEditError(null)
      void (async () => {
        try {
          const result = s.onEdit!(id, trimmed)
          if (isPromiseLike(result)) {
            setEditSaving(true)
            await result
            if (!mountedRef.current) return
            setEditSaving(false)
          }
          returnFocusRef.current = { kind: 'edit', id, fromMouse }
          setEditingId(null)
          setEditError(null)
          announce('Comment updated.')
        } catch (error) {
          if (!mountedRef.current) return
          setEditSaving(false)
          const message = error instanceof Error && error.message ? error.message : 'Could not save edit.'
          setEditError(message)
          announce(message)
        }
      })()
    },
    [announce]
  )

  const startDelete = useCallback((id: string) => {
    const s = stateRef.current
    if (s.disabled || s.editSaving || s.deletingId || !s.onDelete) return
    setEditingId(null)
    setEditError(null)
    setDeleteError(null)
    setConfirmDeleteId(id)
  }, [])

  const cancelDelete = useCallback((fromMouse = false) => {
    const s = stateRef.current
    if (s.deletingId) return
    if (s.confirmDeleteId) returnFocusRef.current = { kind: 'delete', id: s.confirmDeleteId, fromMouse }
    setConfirmDeleteId(null)
    setDeleteError(null)
  }, [])

  const confirmDelete = useCallback(
    (id: string, index: number, fromMouse = false) => {
      const s = stateRef.current
      if (s.disabled || s.deletingId || !s.onDelete) return
      setDeleteError(null)
      const nextId = s.comments[index + 1]?.id ?? null
      pendingDeleteFocusRef.current = { removedId: id, nextId, fromMouse }
      void (async () => {
        try {
          const result = s.onDelete!(id)
          if (isPromiseLike(result)) {
            setDeletingId(id)
            await result
            if (!mountedRef.current) return
            setDeletingId(null)
          }
          setConfirmDeleteId(null)
          setDeleteError(null)
          announce('Comment deleted.')
        } catch (error) {
          if (!mountedRef.current) return
          pendingDeleteFocusRef.current = null
          setDeletingId(null)
          const message =
            error instanceof Error && error.message ? error.message : 'Could not delete comment.'
          setDeleteError(message)
          announce(message)
        }
      })()
    },
    [announce]
  )

  return (
    <section
      ref={rootRef}
      className="iris ir-comment-thread"
      aria-label={label}
      data-disabled={disabled || undefined}
    >
      <span className="ir-sr" role="status">
        {announcement}
      </span>
      <div ref={scrollRef} className="ir-comment-thread-scroll">
        {comments.length > 0 ? (
          <ol className="ir-comment-thread-list" aria-label={label}>
            {comments.map((comment, index) => {
              const isEditing = editingId === comment.id
              const isConfirming = confirmDeleteId === comment.id
              return (
                <CommentRow
                  key={comment.id}
                  comment={comment}
                  index={index}
                  disabled={disabled}
                  canEdit={Boolean(onEdit)}
                  canDelete={Boolean(onDelete)}
                  isEditing={isEditing}
                  editSaving={isEditing && editSaving}
                  editError={isEditing ? editError : null}
                  isConfirming={isConfirming}
                  isDeleting={deletingId === comment.id}
                  deleteError={isConfirming ? deleteError : null}
                  cancelDeleteRef={cancelDeleteRef}
                  onRegisterItem={registerItem}
                  onRegisterEditTrigger={registerEditTrigger}
                  onRegisterDeleteTrigger={registerDeleteTrigger}
                  onReveal={revealItem}
                  onStartEdit={startEdit}
                  onCancelEdit={cancelEdit}
                  onSaveEdit={saveEdit}
                  onStartDelete={startDelete}
                  onCancelDelete={cancelDelete}
                  onConfirmDelete={confirmDelete}
                />
              )
            })}
          </ol>
        ) : (
          <div className="ir-comment-thread-empty">No comments yet</div>
        )}
      </div>

      <CommentComposer
        label={label}
        placeholder={placeholder}
        disabled={disabled}
        composerRef={composerRef}
        onSubmit={onSubmit}
        onBeforeSubmit={handleBeforeSubmit}
        onSubmitFailed={handleSubmitFailed}
        onAnnounce={announce}
      />
    </section>
  )
}
