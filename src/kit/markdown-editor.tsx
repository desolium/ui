import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import * as TabBase from 'radix-ui/tabs'
import Bold from 'lucide-react/icons/bold'
import Code from 'lucide-react/icons/code'
import Italic from 'lucide-react/icons/italic'
import Link2 from 'lucide-react/icons/link-2'
import List from 'lucide-react/icons/list'
import TextQuote from 'lucide-react/icons/text-quote'
import { moveChoice, softenSelection } from './choice'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, useValue, type ValueProps } from './shared'

export interface MarkdownEditorProps extends ValueProps<string> {
  label: string
  renderPreview: (value: string) => ReactNode
  placeholder?: string
  minRows?: number
  maxLength?: number
  disabled?: boolean
  name?: string
}

type FormatKind = 'bold' | 'italic' | 'link' | 'code' | 'list' | 'quote'

interface TextEdit {
  replaceStart: number
  replaceEnd: number
  replacement: string
  selStart: number
  selEnd: number
}

interface SavedView {
  start: number
  end: number
  dir: 'forward' | 'backward' | 'none'
  scrollTop: number
}

function countTrailing(str: string, ch: string) {
  let n = 0
  for (let i = str.length - 1; i >= 0 && str[i] === ch; i--) n++
  return n
}

function countLeading(str: string, ch: string) {
  let n = 0
  for (let i = 0; i < str.length && str[i] === ch; i++) n++
  return n
}

function lineRange(text: string, start: number, end: number) {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  const nextNewline = text.indexOf('\n', end)
  const lineEnd = nextNewline === -1 ? text.length : nextNewline
  return { lineStart, lineEnd }
}

function toggleLinePrefix(
  text: string,
  start: number,
  end: number,
  prefix: string,
  pattern: RegExp
): TextEdit {
  const { lineStart, lineEnd } = lineRange(text, start, end)
  const lines = text.slice(lineStart, lineEnd).split('\n')
  const relevant = lines.length === 1 ? lines : lines.filter((line) => line.trim().length > 0)
  const unwrap = relevant.length > 0 && relevant.every((line) => pattern.test(line))

  let pos = lineStart
  let nextStart = start
  let nextEnd = end
  const out: string[] = []

  for (const line of lines) {
    const lineEndPos = pos + line.length
    let nextLine = line
    if (unwrap) {
      const match = pattern.exec(line)
      if (match) {
        const markerStart = pos + match[1].length
        const removed = match[2].length
        nextLine = match[1] + line.slice(match[1].length + removed)
        if (start > markerStart) nextStart -= Math.min(removed, start - markerStart)
        if (end > markerStart) nextEnd -= Math.min(removed, end - markerStart)
      }
    } else {
      const shouldPrefix = lines.length === 1 || line.trim().length > 0
      if (shouldPrefix && !pattern.test(line)) {
        nextLine = prefix + line
        const added = prefix.length
        if (start >= pos) nextStart += added
        if (end >= pos) nextEnd += added
      }
    }
    out.push(nextLine)
    pos = lineEndPos + 1
  }

  return {
    replaceStart: lineStart,
    replaceEnd: lineEnd,
    replacement: out.join('\n'),
    selStart: nextStart,
    selEnd: nextEnd,
  }
}

function computeFormatEdit(kind: FormatKind, text: string, start: number, end: number): TextEdit {
  const before = text.slice(0, start)
  const selected = text.slice(start, end)
  const after = text.slice(end)

  if (kind === 'bold') {
    if (before.endsWith('**') && after.startsWith('**')) {
      return {
        replaceStart: start - 2,
        replaceEnd: end + 2,
        replacement: selected,
        selStart: start - 2,
        selEnd: end - 2,
      }
    }
    if (
      selected.length >= 4 &&
      selected.startsWith('**') &&
      selected.endsWith('**') &&
      !selected.slice(2, -2).includes('**')
    ) {
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: selected.slice(2, -2),
        selStart: start,
        selEnd: end - 4,
      }
    }
    return {
      replaceStart: start,
      replaceEnd: end,
      replacement: '**' + selected + '**',
      selStart: start + 2,
      selEnd: end + 2,
    }
  }

  if (kind === 'italic') {
    const beforeStars = countTrailing(before, '*')
    const afterStars = countLeading(after, '*')
    if (beforeStars % 2 === 1 && afterStars % 2 === 1) {
      return {
        replaceStart: start - 1,
        replaceEnd: end + 1,
        replacement: selected,
        selStart: start - 1,
        selEnd: end - 1,
      }
    }
    const lead = countLeading(selected, '*')
    const trail = countTrailing(selected, '*')
    if (selected.length >= 2 && lead % 2 === 1 && trail % 2 === 1 && selected.length >= lead + trail) {
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: selected.slice(1, -1),
        selStart: start,
        selEnd: end - 2,
      }
    }
    return {
      replaceStart: start,
      replaceEnd: end,
      replacement: '*' + selected + '*',
      selStart: start + 1,
      selEnd: end + 1,
    }
  }

  if (kind === 'code') {
    if (selected.includes('\n')) {
      if (before.endsWith('```\n') && after.startsWith('\n```')) {
        return {
          replaceStart: start - 4,
          replaceEnd: end + 4,
          replacement: selected,
          selStart: start - 4,
          selEnd: end - 4,
        }
      }
      if (selected.startsWith('```\n') && selected.endsWith('\n```') && selected.length >= 8) {
        return {
          replaceStart: start,
          replaceEnd: end,
          replacement: selected.slice(4, -4),
          selStart: start,
          selEnd: end - 8,
        }
      }
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: '```\n' + selected + '\n```',
        selStart: start + 4,
        selEnd: end + 4,
      }
    }
    if (countTrailing(before, '`') === 1 && countLeading(after, '`') === 1) {
      return {
        replaceStart: start - 1,
        replaceEnd: end + 1,
        replacement: selected,
        selStart: start - 1,
        selEnd: end - 1,
      }
    }
    if (
      selected.length >= 2 &&
      countLeading(selected, '`') === 1 &&
      countTrailing(selected, '`') === 1 &&
      !selected.slice(1, -1).includes('`')
    ) {
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: selected.slice(1, -1),
        selStart: start,
        selEnd: end - 2,
      }
    }
    return {
      replaceStart: start,
      replaceEnd: end,
      replacement: '`' + selected + '`',
      selStart: start + 1,
      selEnd: end + 1,
    }
  }

  if (kind === 'link') {
    const whole = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(selected)
    if (whole) {
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: whole[1],
        selStart: start,
        selEnd: start + whole[1].length,
      }
    }
    const afterLink = /^\]\([^)]*\)/.exec(after)
    if (before.endsWith('[') && afterLink) {
      return {
        replaceStart: start - 1,
        replaceEnd: end + afterLink[0].length,
        replacement: selected,
        selStart: start - 1,
        selEnd: end - 1,
      }
    }
    const beforeLink = /\[([^\]]*)\]\($/.exec(before)
    if (beforeLink && after.startsWith(')')) {
      const linkLabel = beforeLink[1]
      const linkStart = start - beforeLink[0].length
      return {
        replaceStart: linkStart,
        replaceEnd: end + 1,
        replacement: linkLabel,
        selStart: linkStart,
        selEnd: linkStart + linkLabel.length,
      }
    }
    if (/^https?:\/\/\S+$/i.test(selected.trim())) {
      const url = selected.trim()
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: '[label](' + url + ')',
        selStart: start + 1,
        selEnd: start + 6,
      }
    }
    if (selected.length > 0) {
      const urlStart = start + selected.length + 3
      return {
        replaceStart: start,
        replaceEnd: end,
        replacement: '[' + selected + '](https://)',
        selStart: urlStart,
        selEnd: urlStart + 8,
      }
    }
    return {
      replaceStart: start,
      replaceEnd: end,
      replacement: '[text](https://)',
      selStart: start + 1,
      selEnd: start + 5,
    }
  }

  if (kind === 'list') {
    return toggleLinePrefix(text, start, end, '- ', /^(\s*)([-*+]\s)/)
  }

  return toggleLinePrefix(text, start, end, '> ', /^(\s*)(>\s?)/)
}

function computeEnterListEdit(text: string, pos: number): TextEdit | null {
  const { lineStart, lineEnd } = lineRange(text, pos, pos)
  const beforeCaret = text.slice(lineStart, pos)
  const afterCaret = text.slice(pos, lineEnd)

  const unordered = /^(\s*)([-*+])(\s+\[[ xX]\])?(\s+)(.*)$/.exec(beforeCaret)
  if (unordered) {
    const [, indent, marker, task, space, rest] = unordered
    if (rest.trim() === '' && afterCaret.trim() === '') {
      return {
        replaceStart: lineStart,
        replaceEnd: lineEnd,
        replacement: '',
        selStart: lineStart,
        selEnd: lineStart,
      }
    }
    const nextPrefix = task ? indent + marker + ' [ ] ' : indent + marker + space
    const nextPos = pos + 1 + nextPrefix.length
    return {
      replaceStart: pos,
      replaceEnd: pos,
      replacement: '\n' + nextPrefix,
      selStart: nextPos,
      selEnd: nextPos,
    }
  }

  const ordered = /^(\s*)(\d+)([.)])(\s+)(.*)$/.exec(beforeCaret)
  if (ordered) {
    const [, indent, num, punct, space, rest] = ordered
    if (rest.trim() === '' && afterCaret.trim() === '') {
      return {
        replaceStart: lineStart,
        replaceEnd: lineEnd,
        replacement: '',
        selStart: lineStart,
        selEnd: lineStart,
      }
    }
    const nextPrefix = indent + String(Number(num) + 1) + punct + space
    const nextPos = pos + 1 + nextPrefix.length
    return {
      replaceStart: pos,
      replaceEnd: pos,
      replacement: '\n' + nextPrefix,
      selStart: nextPos,
      selEnd: nextPos,
    }
  }

  return null
}

function countTrailingAt(str: string, endIndex: number, ch: string) {
  let n = 0
  for (let i = endIndex - 1; i >= 0 && str[i] === ch; i--) n++
  return n
}

function countLeadingAt(str: string, startIndex: number, ch: string) {
  let n = 0
  for (let i = startIndex; i < str.length && str[i] === ch; i++) n++
  return n
}

const FMT_BOLD = 1
const FMT_ITALIC = 2
const FMT_LINK = 4
const FMT_CODE = 8
const FMT_LIST = 16
const FMT_QUOTE = 32

const formatBit: Record<FormatKind, number> = {
  bold: FMT_BOLD,
  italic: FMT_ITALIC,
  link: FMT_LINK,
  code: FMT_CODE,
  list: FMT_LIST,
  quote: FMT_QUOTE,
}

function hasListPrefix(text: string, lineStart: number, lineEnd: number) {
  let i = lineStart
  while (i < lineEnd && (text[i] === ' ' || text[i] === '\t')) i++
  if (i + 1 >= lineEnd) return false
  const ch = text[i]
  return (ch === '-' || ch === '*' || ch === '+') && (text[i + 1] === ' ' || text[i + 1] === '\t')
}

function hasQuotePrefix(text: string, lineStart: number, lineEnd: number) {
  let i = lineStart
  while (i < lineEnd && (text[i] === ' ' || text[i] === '\t')) i++
  return i < lineEnd && text[i] === '>'
}

function detectFormatMask(text: string, start: number, end: number): number {
  const selLen = end - start
  let mask = 0

  const bold =
    (start >= 2 &&
      text[start - 1] === '*' &&
      text[start - 2] === '*' &&
      text[end] === '*' &&
      text[end + 1] === '*') ||
    (selLen >= 4 &&
      text[start] === '*' &&
      text[start + 1] === '*' &&
      text[end - 2] === '*' &&
      text[end - 1] === '*' &&
      !text.slice(start + 2, end - 2).includes('**'))
  if (bold) mask |= FMT_BOLD

  let italic =
    countTrailingAt(text, start, '*') % 2 === 1 && countLeadingAt(text, end, '*') % 2 === 1
  if (!italic && selLen >= 2 && text[start] === '*' && text[end - 1] === '*') {
    const selected = text.slice(start, end)
    const leadStars = countLeading(selected, '*')
    const trailStars = countTrailing(selected, '*')
    italic = leadStars % 2 === 1 && trailStars % 2 === 1 && selLen >= leadStars + trailStars
  }
  if (italic) mask |= FMT_ITALIC

  let code =
    (countTrailingAt(text, start, '`') === 1 && countLeadingAt(text, end, '`') === 1) ||
    (start >= 4 && text.slice(start - 4, start) === '```\n' && text.slice(end, end + 4) === '\n```') ||
    (selLen >= 8 &&
      text.slice(start, start + 4) === '```\n' &&
      text.slice(end - 4, end) === '\n```')
  if (!code && selLen >= 2 && text[start] === '`' && text[end - 1] === '`') {
    const selected = text.slice(start, end)
    code =
      countLeading(selected, '`') === 1 &&
      countTrailing(selected, '`') === 1 &&
      !selected.slice(1, -1).includes('`')
  }
  if (code) mask |= FMT_CODE

  let link = false
  if (selLen >= 4 && text[start] === '[' && text[end - 1] === ')') {
    link = /^\[([^\]]*)\]\(([^)]*)\)$/.test(text.slice(start, end))
  }
  if (
    !link &&
    start >= 1 &&
    text[start - 1] === '[' &&
    text[end] === ']' &&
    text[end + 1] === '('
  ) {
    link = text.indexOf(')', end + 2) !== -1
  }
  if (
    !link &&
    start >= 3 &&
    text[start - 1] === '(' &&
    text[start - 2] === ']' &&
    text[end] === ')'
  ) {
    const open = text.lastIndexOf('[', start - 3)
    link = open !== -1 && text.indexOf(']', open + 1) === start - 2
  }
  if (link) mask |= FMT_LINK

  const { lineStart, lineEnd } = lineRange(text, start, end)
  const nl = text.indexOf('\n', lineStart)
  if (nl === -1 || nl >= lineEnd) {
    if (hasListPrefix(text, lineStart, lineEnd)) mask |= FMT_LIST
    if (hasQuotePrefix(text, lineStart, lineEnd)) mask |= FMT_QUOTE
  } else {
    const lines = text.slice(lineStart, lineEnd).split('\n')
    const relevant = lines.filter((line) => line.trim().length > 0)
    if (relevant.length > 0) {
      if (relevant.every((line) => /^(\s*)([-*+]\s)/.test(line))) mask |= FMT_LIST
      if (relevant.every((line) => /^(\s*)(>\s?)/.test(line))) mask |= FMT_QUOTE
    }
  }

  return mask
}

const formatActions: readonly {
  kind: FormatKind
  label: string
  shortcut?: string
  icon: typeof Bold
}[] = [
  { kind: 'bold', label: 'Bold', shortcut: 'Cmd/Ctrl+B', icon: Bold },
  { kind: 'italic', label: 'Italic', shortcut: 'Cmd/Ctrl+I', icon: Italic },
  { kind: 'link', label: 'Link', shortcut: 'Cmd/Ctrl+K', icon: Link2 },
  { kind: 'code', label: 'Code', icon: Code },
  { kind: 'list', label: 'List', icon: List },
  { kind: 'quote', label: 'Quote', icon: TextQuote },
]

export function MarkdownEditor({
  label,
  renderPreview,
  placeholder = 'Write Markdown…',
  minRows = 4,
  maxLength,
  disabled = false,
  name,
  ...props
}: MarkdownEditorProps) {
  const [value, set] = useValue(props, '')
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const [lockedHeight, setLockedHeight] = useState<number | null>(null)
  const [formatMask, setFormatMask] = useState(() => detectFormatMask(value, 0, 0))
  const [activeTool, setActiveTool] = useState(0)
  const [limitStatus, setLimitStatus] = useState('')

  const fieldId = useId()
  const countId = fieldId + '-count'
  const rows = Number.isFinite(minRows) ? clamp(Math.floor(minRows), 2, 24) : 4
  const limit =
    maxLength != null && Number.isFinite(maxLength) && maxLength >= 0 ? Math.floor(maxLength) : undefined
  const atLimit = limit != null && value.length >= limit
  const nearLimit =
    limit != null &&
    limit > 0 &&
    value.length < limit &&
    (value.length / limit >= 0.85 || (limit > 2 && limit - value.length <= 1))

  const frameRef = useRef<HTMLDivElement>(null)
  const counterRef = useRef<HTMLSpanElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const toolRefs = useRef<(HTMLButtonElement | null)[]>([])
  const composingRef = useRef(false)
  const repeatingRef = useRef(false)
  const pasteLenRef = useRef<number | null>(null)
  const announcedRef = useRef(false)
  const didChangeRef = useRef(false)
  const savedViewRef = useRef<SavedView>({ start: 0, end: 0, dir: 'none', scrollTop: 0 })
  const lastMaskedValueRef = useRef(value)
  const restoreViewRef = useRef(false)
  const pendingSelectionRef = useRef<{ start: number; end: number; scrollTop: number } | null>(null)

  function refuseLimit() {
    if (limit == null) return
    respond(frameRef.current, 'refuse')
    respond(counterRef.current, 'pop')
    if (!announcedRef.current) {
      announcedRef.current = true
      setLimitStatus(limit === 1 ? '1 character limit reached.' : `${limit} character limit reached.`)
    }
  }

  useEffect(() => {
    if (limit == null || value.length < limit) {
      announcedRef.current = false
      setLimitStatus('')
    }
  }, [value.length, limit])

  useEffect(() => {
    announcedRef.current = false
    setLimitStatus('')
  }, [limit])

  useEffect(() => {
    const el = textareaRef.current
    if (!el || limit == null) return
    const cap = limit
    function handleBeforeInput(e: InputEvent) {
      if (e.defaultPrevented || !el || el.disabled || el.readOnly) return
      if (e.isComposing || composingRef.current || e.inputType === 'insertCompositionText') return
      if (!e.inputType.startsWith('insert')) return
      let incoming = 0
      if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') {
        incoming = 1
      } else if (e.inputType === 'insertFromPaste') {
        const pasted = e.data ?? e.dataTransfer?.getData('text/plain')
        incoming = pasted != null ? pasted.replace(/\r\n?/g, '\n').length : (pasteLenRef.current ?? 0)
        pasteLenRef.current = null
      } else if (e.inputType === 'insertFromDrop') {
        const dropped = e.data ?? e.dataTransfer?.getData('text/plain') ?? ''
        incoming = dropped.replace(/\r\n?/g, '\n').length
      } else if (e.inputType === 'insertText') {
        const raw = e.data ? e.data.replace(/\r\n?/g, '\n').length : 0
        incoming = Math.max(1, raw)
      } else {
        incoming = e.data ? e.data.replace(/\r\n?/g, '\n').length : 0
      }
      if (incoming <= 0) return
      const start = el.selectionStart ?? el.value.length
      const end = el.selectionEnd ?? start
      const selected = Math.max(0, end - start)
      if (el.value.length - selected + incoming > cap && !repeatingRef.current) {
        refuseLimit()
      }
    }
    el.addEventListener('beforeinput', handleBeforeInput)
    return () => el.removeEventListener('beforeinput', handleBeforeInput)
  }, [limit])

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current
    const el = textareaRef.current
    if (!pending || !el || mode !== 'write') return
    pendingSelectionRef.current = null
    if (el.ownerDocument.activeElement === el) {
      el.setSelectionRange(pending.start, pending.end)
    }
    el.scrollTop = pending.scrollTop
    savedViewRef.current = {
      start: pending.start,
      end: pending.end,
      dir: el.selectionDirection ?? 'none',
      scrollTop: pending.scrollTop,
    }
    lastMaskedValueRef.current = el.value
    setFormatMask(detectFormatMask(el.value, pending.start, pending.end))
  }, [value, mode])

  useEffect(() => {
    if (lastMaskedValueRef.current === value) return
    lastMaskedValueRef.current = value
    const el = textareaRef.current
    const start = Math.min(el?.selectionStart ?? savedViewRef.current.start, value.length)
    const end = Math.min(el?.selectionEnd ?? savedViewRef.current.end, value.length)
    setFormatMask(detectFormatMask(value, start, end))
  }, [value])

  useLayoutEffect(() => {
    if (mode !== 'write' || !restoreViewRef.current) return
    restoreViewRef.current = false
    const el = textareaRef.current
    if (!el) return
    const saved = savedViewRef.current
    const active = el.ownerDocument.activeElement as HTMLElement | null
    el.scrollTop = saved.scrollTop
    el.setSelectionRange(saved.start, saved.end, saved.dir)
    el.scrollTop = saved.scrollTop
    if (active && active !== el && el.ownerDocument.activeElement !== active) {
      active.focus({ preventScroll: true })
    }
    lastMaskedValueRef.current = el.value
    setFormatMask(detectFormatMask(el.value, saved.start, saved.end))
  }, [mode])

  function snapshotTextarea(el: HTMLTextAreaElement | null) {
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? start
    savedViewRef.current = {
      start,
      end,
      dir: el.selectionDirection ?? 'none',
      scrollTop: el.scrollTop,
    }
    lastMaskedValueRef.current = el.value
    setFormatMask(detectFormatMask(el.value, start, end))
  }

  function handleModeChange(next: string) {
    if (disabled || (next !== 'write' && next !== 'preview') || next === mode) return
    if (mode === 'write' && next === 'preview') {
      const el = textareaRef.current
      if (el) {
        snapshotTextarea(el)
        const measured = el.getBoundingClientRect().height
        if (measured > 0) setLockedHeight(measured)
      }
    } else if (mode === 'preview' && next === 'write') {
      restoreViewRef.current = true
    }
    setMode(next)
  }

  function applyEdit(edit: TextEdit) {
    const el = textareaRef.current
    if (!el || disabled || mode !== 'write') return
    const before = el.value
    const nextLength = before.length - (edit.replaceEnd - edit.replaceStart) + edit.replacement.length
    if (limit != null && nextLength > limit) {
      refuseLimit()
      return
    }

    const expected = before.slice(0, edit.replaceStart) + edit.replacement + before.slice(edit.replaceEnd)
    const scrollTop = el.scrollTop
    if (el.ownerDocument.activeElement !== el) {
      el.focus({ preventScroll: true })
    }
    if (el.selectionStart !== edit.replaceStart || el.selectionEnd !== edit.replaceEnd) {
      el.setSelectionRange(edit.replaceStart, edit.replaceEnd)
    }

    didChangeRef.current = false
    let applied = false
    try {
      if (typeof el.ownerDocument.execCommand === 'function') {
        const ran =
          edit.replacement === ''
            ? el.ownerDocument.execCommand('delete', false)
            : el.ownerDocument.execCommand('insertText', false, edit.replacement)
        applied = ran && el.value === expected
      }
    } catch {
      applied = false
    }

    if (!applied) {
      el.setRangeText(edit.replacement, edit.replaceStart, edit.replaceEnd, 'end')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    if (!didChangeRef.current) set(expected)

    pendingSelectionRef.current = { start: edit.selStart, end: edit.selEnd, scrollTop }
    el.setSelectionRange(edit.selStart, edit.selEnd)
    el.scrollTop = scrollTop
    savedViewRef.current = {
      start: edit.selStart,
      end: edit.selEnd,
      dir: el.selectionDirection ?? 'none',
      scrollTop,
    }
    lastMaskedValueRef.current = expected
    setFormatMask(detectFormatMask(expected, edit.selStart, edit.selEnd))
  }

  function applyFormat(kind: FormatKind) {
    const el = textareaRef.current
    if (!el || disabled || mode !== 'write') return
    const start = el.selectionStart ?? savedViewRef.current.start
    const end = el.selectionEnd ?? savedViewRef.current.end
    const edit = computeFormatEdit(kind, el.value, start, end)
    applyEdit(edit)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    repeatingRef.current = e.repeat
    if (disabled || e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) return

    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      const key = e.key.toLowerCase()
      if (key === 'b') {
        e.preventDefault()
        if (!e.repeat) applyFormat('bold')
        return
      }
      if (key === 'i') {
        e.preventDefault()
        if (!e.repeat) applyFormat('italic')
        return
      }
      if (key === 'k') {
        e.preventDefault()
        if (!e.repeat) applyFormat('link')
        return
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const el = e.currentTarget
      if (el.selectionStart === el.selectionEnd) {
        const edit = computeEnterListEdit(el.value, el.selectionStart)
        if (edit) {
          const nextLength =
            el.value.length - (edit.replaceEnd - edit.replaceStart) + edit.replacement.length
          if (limit == null || nextLength <= limit) {
            e.preventDefault()
            applyEdit(edit)
          } else if (!e.repeat) {
            e.preventDefault()
            refuseLimit()
          }
        }
      }
    }
  }

  function handleToolbarKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (toolsDisabled || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    const current = toolRefs.current.findIndex((btn) => btn === e.target)
    if (current < 0) return
    e.preventDefault()
    const total = formatActions.length
    const rtl = e.currentTarget.matches(':dir(rtl)')
    const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? total - 1
          : (current + step + total) % total
    flushSync(() => {
      setActiveTool(next)
    })
    toolRefs.current[next]?.focus()
  }

  const tabIndex = mode === 'write' ? 0 : 1
  const preview = useMemo(
    () => (mode === 'preview' ? renderPreview?.(value) : null),
    [mode, renderPreview, value]
  )
  const emptyPreview = preview === null || preview === undefined || preview === false || preview === ''
  const toolsDisabled = disabled || mode !== 'write'

  return (
    <div
      className="iris ir-markdown-editor"
      data-disabled={disabled || undefined}
      style={{ '--ir-md-rows': rows } as CSSProperties}
    >
      <div className="ir-markdown-editor-label-row">
        <label htmlFor={fieldId} className="ir-markdown-editor-label">
          {label}
        </label>
        {limit != null && (
          <span
            ref={counterRef}
            id={countId}
            className="ir-value ir-markdown-editor-count"
            data-near={nearLimit || undefined}
            data-limit={atLimit || undefined}
            aria-label={`${value.length} of ${limit} characters`}
          >
            {value.length}/{limit}
          </span>
        )}
      </div>

      <TabBase.Root
        ref={frameRef}
        className="ir-markdown-editor-frame"
        data-limit={atLimit || undefined}
        value={mode}
        onValueChange={handleModeChange}
      >
        <div className="ir-markdown-editor-head">
          <TabBase.List
            className="ir-markdown-editor-tabs"
            aria-label={`${label} view`}
            onKeyDownCapture={moveChoice}
            style={{ '--at': tabIndex } as CSSProperties}
          >
            <TabBase.Trigger
              {...pressFeedback}
              value="write"
              disabled={disabled}
              className="ir-markdown-editor-tab"
            >
              <span>Write</span>
            </TabBase.Trigger>
            <TabBase.Trigger
              {...pressFeedback}
              value="preview"
              disabled={disabled}
              className="ir-markdown-editor-tab"
            >
              <span>Preview</span>
            </TabBase.Trigger>
            <span className="ir-markdown-editor-tab-line" aria-hidden onTransitionRun={softenSelection}>
              <span />
            </span>
          </TabBase.List>

          <div
            role="toolbar"
            className="ir-markdown-editor-toolbar"
            aria-label="Formatting"
            aria-orientation="horizontal"
            onKeyDown={handleToolbarKeyDown}
          >
            {formatActions.map(({ kind, label: actionLabel, shortcut, icon: Icon }, i) => (
              <button
                key={kind}
                ref={(node) => {
                  toolRefs.current[i] = node
                }}
                {...pressFeedback}
                type="button"
                className="ir-action ir-markdown-editor-tool"
                tabIndex={toolsDisabled ? -1 : activeTool === i ? 0 : -1}
                disabled={toolsDisabled}
                aria-label={actionLabel}
                aria-pressed={mode === 'write' ? Boolean(formatMask & formatBit[kind]) : false}
                title={shortcut ? `${actionLabel} (${shortcut})` : actionLabel}
                onFocus={() => setActiveTool(i)}
                onMouseDown={(e) => {
                  // Keep the textarea selection intact when clicking a format control with a pointer.
                  if (!toolsDisabled) e.preventDefault()
                }}
                onClick={() => applyFormat(kind)}
              >
                <span aria-hidden>
                  <Icon size={15} />
                </span>
              </button>
            ))}
          </div>
        </div>

        <TabBase.Content
          value="write"
          forceMount
          hidden={mode !== 'write'}
          tabIndex={-1}
          className="ir-markdown-editor-panel"
        >
          <textarea
            ref={textareaRef}
            id={fieldId}
            name={name}
            className="ir-markdown-editor-input"
            placeholder={placeholder}
            rows={rows}
            maxLength={limit}
            disabled={disabled}
            aria-describedby={limit != null ? countId : undefined}
            value={value}
            onCompositionStart={() => {
              composingRef.current = true
            }}
            onCompositionEnd={() => {
              composingRef.current = false
            }}
            onChange={(e) => {
              didChangeRef.current = true
              set(e.target.value)
              snapshotTextarea(e.target)
            }}
            onPaste={(e) => {
              if (limit != null) {
                pasteLenRef.current = e.clipboardData.getData('text').replace(/\r\n?/g, '\n').length
                queueMicrotask(() => {
                  pasteLenRef.current = null
                })
              }
            }}
            onSelect={(e) => snapshotTextarea(e.currentTarget)}
            onKeyUp={(e) => {
              repeatingRef.current = false
              snapshotTextarea(e.currentTarget)
            }}
            onMouseUp={(e) => snapshotTextarea(e.currentTarget)}
            onScroll={(e) => {
              savedViewRef.current.scrollTop = e.currentTarget.scrollTop
            }}
            onBlur={(e) => {
              composingRef.current = false
              repeatingRef.current = false
              if (announcedRef.current) {
                announcedRef.current = false
                setLimitStatus('')
              }
              snapshotTextarea(e.currentTarget)
            }}
            onKeyDown={handleKeyDown}
          />
        </TabBase.Content>

        <TabBase.Content value="preview" className="ir-markdown-editor-panel" tabIndex={-1}>
          <div
            className="ir-markdown-editor-preview"
            tabIndex={disabled ? -1 : 0}
            aria-disabled={disabled || undefined}
            aria-label={`${label} preview`}
            style={lockedHeight != null ? { height: lockedHeight } : undefined}
          >
            {emptyPreview ? <p className="ir-markdown-editor-empty">Nothing to preview.</p> : preview}
          </div>
        </TabBase.Content>
      </TabBase.Root>
      {limit != null && (
        <span className="ir-sr" role="status" aria-atomic="true">
          {limitStatus}
        </span>
      )}
    </div>
  )
}
