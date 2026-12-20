import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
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

function syncTextareaHeight(el: HTMLTextAreaElement | null, maxRows: number) {
  if (!el) return
  const style = getComputedStyle(el)
  const line = parseFloat(style.lineHeight) || 18
  const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
  const minHeight = line + pad
  const maxHeight = line * maxRows + pad
  const scrollTop = el.scrollTop
  el.style.height = 'auto'
  const needed = el.scrollHeight
  const next = Math.min(maxHeight, Math.max(minHeight, needed))
  el.style.height = next + 'px'
  el.style.overflowY = needed > maxHeight + 1 ? 'auto' : 'hidden'
  if (needed > maxHeight + 1) el.scrollTop = scrollTop
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return value != null && typeof (value as PromiseLike<unknown>).then === 'function'
}

export function CommentThread({
  label,
  comments = [],
  onSubmit,
  onEdit,
  onDelete,
  placeholder = 'Add a comment…',
  disabled = false,
}: CommentThreadProps) {
  const [draft, setDraft] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const rootRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const editFieldRef = useRef<HTMLTextAreaElement>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const editTriggerRefs = useRef(new Map<string, HTMLButtonElement>())
  const deleteTriggerRefs = useRef(new Map<string, HTMLButtonElement>())
  const composingRef = useRef(false)
  const editComposingRef = useRef(false)
  const mountedRef = useRef(true)
  const pendingScrollRef = useRef(false)
  const lastKnownIdRef = useRef<string | null>(comments.at(-1)?.id ?? null)
  const pendingDeleteFocusRef = useRef<{ removedId: string; nextId: string | null; fromMouse: boolean } | null>(null)
  const returnFocusRef = useRef<{ kind: 'edit' | 'delete'; id: string; fromMouse: boolean } | null>(null)
  const lastAnnouncementRef = useRef('')

  function announce(message: string) {
    const next = message === lastAnnouncementRef.current ? message + '\u200b' : message
    lastAnnouncementRef.current = next
    setAnnouncement(next)
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    syncTextareaHeight(composerRef.current, 4)
  }, [draft])

  useEffect(() => {
    const el = composerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => syncTextareaHeight(el, 4))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const el = editFieldRef.current
    if (!editingId || !el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => syncTextareaHeight(el, 5))
    observer.observe(el)
    return () => observer.disconnect()
  }, [editingId])

  function revealItem(id: string) {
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
  }

  useBeforePaint(() => {
    if (!editingId) return
    const el = editFieldRef.current
    if (!el) return
    syncTextareaHeight(el, 5)
    revealItem(editingId)
    el.focus({ preventScroll: true })
    const end = el.value.length
    el.setSelectionRange(end, end)
  }, [editingId])

  useBeforePaint(() => {
    if (!editingId) return
    syncTextareaHeight(editFieldRef.current, 5)
    revealItem(editingId)
  }, [editDraft, editingId])

  useBeforePaint(() => {
    if (!confirmDeleteId) return
    revealItem(confirmDeleteId)
    cancelDeleteRef.current?.focus({ preventScroll: true })
  }, [confirmDeleteId])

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

  const canSend = !disabled && !submitting && draft.trim().length > 0

  async function handleSubmit() {
    const trimmed = draft.trim()
    if (disabled || submitting || !trimmed || !onSubmit) return
    setSubmitError(null)
    pendingScrollRef.current = true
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
      announce('Comment sent.')
      composerRef.current?.focus({ preventScroll: true })
    } catch (error) {
      if (!mountedRef.current) return
      pendingScrollRef.current = false
      setSubmitting(false)
      const message = error instanceof Error && error.message ? error.message : 'Could not send comment.'
      setSubmitError(message)
      announce(message)
    }
  }

  function startEdit(comment: CommentThreadItem) {
    if (disabled || comment.pending || editSaving || deletingId || !onEdit) return
    setConfirmDeleteId(null)
    setDeleteError(null)
    setEditError(null)
    setEditDraft(comment.body)
    setEditingId(comment.id)
  }

  function cancelEdit(fromMouse = false) {
    if (editSaving) return
    if (editingId) returnFocusRef.current = { kind: 'edit', id: editingId, fromMouse }
    setEditingId(null)
    setEditError(null)
  }

  async function saveEdit(id: string, fromMouse = false) {
    const trimmed = editDraft.trim()
    if (disabled || editSaving || !trimmed || !onEdit) return
    setEditError(null)
    try {
      const result = onEdit(id, trimmed)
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
  }

  function startDelete(id: string) {
    if (disabled || editSaving || deletingId || !onDelete) return
    setEditingId(null)
    setEditError(null)
    setDeleteError(null)
    setConfirmDeleteId(id)
  }

  function cancelDelete(fromMouse = false) {
    if (deletingId) return
    if (confirmDeleteId) returnFocusRef.current = { kind: 'delete', id: confirmDeleteId, fromMouse }
    setConfirmDeleteId(null)
    setDeleteError(null)
  }

  async function confirmDelete(id: string, index: number, fromMouse = false) {
    if (disabled || deletingId || !onDelete) return
    setDeleteError(null)
    const nextId = comments[index + 1]?.id ?? null
    pendingDeleteFocusRef.current = { removedId: id, nextId, fromMouse }
    try {
      const result = onDelete(id)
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
      const message = error instanceof Error && error.message ? error.message : 'Could not delete comment.'
      setDeleteError(message)
      announce(message)
    }
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  function handleEditKeyDown(e: KeyboardEvent<HTMLTextAreaElement>, id: string) {
    if (e.nativeEvent.isComposing || editComposingRef.current || e.keyCode === 229) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey) {
      e.preventDefault()
      void saveEdit(id)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cancelEdit()
    }
  }

  function focusComposer(e: MouseEvent<HTMLDivElement>) {
    if (disabled) return
    if (e.target instanceof Element && e.target.closest('button')) return
    composerRef.current?.focus()
  }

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
              const isDeleting = deletingId === comment.id
              const canManage =
                Boolean(comment.own) && !disabled && !comment.pending && Boolean(onEdit || onDelete)
              return (
                <li
                  key={comment.id}
                  ref={(node) => {
                    if (node) itemRefs.current.set(comment.id, node)
                    else itemRefs.current.delete(comment.id)
                  }}
                  tabIndex={-1}
                  className="ir-comment-thread-item"
                  data-own={comment.own || undefined}
                  data-pending={comment.pending || undefined}
                  data-failed={comment.failed || undefined}
                >
                  <span className="ir-comment-thread-avatar" aria-hidden="true">
                    {getInitials(comment.author)}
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
                          {onEdit && (
                            <button
                              {...pressFeedback}
                              ref={(node) => {
                                if (node) editTriggerRefs.current.set(comment.id, node)
                                else editTriggerRefs.current.delete(comment.id)
                              }}
                              type="button"
                              className="ir-comment-thread-icon-btn"
                              aria-label={`Edit comment by ${comment.author}`}
                              onClick={() => startEdit(comment)}
                            >
                              <Pencil size={13} aria-hidden />
                            </button>
                          )}
                          {onDelete && (
                            <button
                              {...pressFeedback}
                              ref={(node) => {
                                if (node) deleteTriggerRefs.current.set(comment.id, node)
                                else deleteTriggerRefs.current.delete(comment.id)
                              }}
                              type="button"
                              className="ir-comment-thread-icon-btn"
                              aria-label={`Delete comment by ${comment.author}`}
                              onClick={() => startDelete(comment.id)}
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
                              setEditDraft(e.target.value)
                              syncTextareaHeight(e.target, 5)
                            }}
                            onKeyDown={(e) => handleEditKeyDown(e, comment.id)}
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
                              onClick={(e) => cancelEdit(e.detail > 0)}
                            >
                              <span className="ir-contact">Cancel</span>
                            </button>
                            <button
                              {...pressFeedback}
                              type="button"
                              className="ir-comment-thread-btn"
                              data-tone="primary"
                              disabled={editSaving || !editDraft.trim()}
                              onClick={(e) => void saveEdit(comment.id, e.detail > 0)}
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
                            cancelDelete()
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
                            onClick={(e) => cancelDelete(e.detail > 0)}
                          >
                            <span className="ir-contact">Cancel</span>
                          </button>
                          <button
                            {...pressFeedback}
                            type="button"
                            className="ir-comment-thread-btn"
                            data-tone="primary"
                            disabled={isDeleting}
                            onClick={(e) => void confirmDelete(comment.id, index, e.detail > 0)}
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
            })}
          </ol>
        ) : (
          <div className="ir-comment-thread-empty">No comments yet</div>
        )}
      </div>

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
              syncTextareaHeight(e.target, 4)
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
    </section>
  )
}
