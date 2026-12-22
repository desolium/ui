import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Check from 'lucide-react/icons/check'
import Copy from 'lucide-react/icons/copy'
import { pressFeedback } from './press'
import { highlight as tokenize, type SyntaxToken } from './syntax'

export interface CodeBlockProps {
  code: string
  label?: string
  language?: string
  syntax?: boolean
  lineNumbers?: boolean
  startLine?: number
  highlight?: readonly number[]
  wrap?: boolean
  maxHeight?: number | string
  renderLine?: (line: string, index: number) => ReactNode
  onCopy?: (code: string) => void
}

function normalizeCode(raw: string) {
  const normalized = raw.replace(/\r\n?/g, '\n')
  if (normalized === '') return { copyText: '', lines: [] as string[] }
  const copyText = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized
  return { copyText, lines: copyText.split('\n') }
}

const CodeLines = memo(function CodeLines({
  lines,
  tokens,
  firstLine,
  lineNumbers,
  highlightSet,
  renderLine,
}: {
  lines: readonly string[]
  tokens: SyntaxToken[][] | null
  firstLine: number
  lineNumbers: boolean
  highlightSet: ReadonlySet<number> | null
  renderLine?: (line: string, index: number) => ReactNode
}) {
  if (lines.length === 0) return <div className="ir-code-block-empty" />
  return (
    <>
      {lines.map((line, index) => {
        const lineNumber = firstLine + index
        const isHighlighted = highlightSet?.has(lineNumber) ?? false
        const content = renderLine
          ? renderLine(line, index)
          : line &&
            (tokens?.[index]?.map((token, i) =>
              token.kind ? (
                <span key={i} data-code={token.kind}>
                  {token.text}
                </span>
              ) : (
                token.text
              )
            ) ??
              line)
        return (
          <div key={index} className="ir-code-block-line" data-highlight={isHighlighted || undefined}>
            {lineNumbers && (
              <span className="ir-code-block-gutter" data-line={lineNumber} aria-hidden="true" />
            )}
            <span className="ir-code-block-text">{content === '' ? <br /> : content}</span>
          </div>
        )
      })}
    </>
  )
})

export function CodeBlock({
  code,
  label,
  language,
  syntax,
  lineNumbers = true,
  startLine = 1,
  highlight,
  wrap = false,
  maxHeight,
  renderLine,
  onCopy,
}: CodeBlockProps) {
  const titleId = useId()
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLPreElement>(null)
  const codeRef = useRef<HTMLElement>(null)
  const onCopyRef = useRef(onCopy)
  const sequence = useRef(0)
  const [scrollable, setScrollable] = useState(false)
  const [status, setStatus] = useState<{ text: string; kind: 'copied' | 'selected' } | null>(null)
  const [copyCycles, setCopyCycles] = useState(0)

  const source = typeof code === 'string' ? code : ''
  const { copyText, lines } = useMemo(() => normalizeCode(source), [source])
  const tokens = useMemo(() => {
    if (!syntax) return null
    const ext = label?.includes('.') ? label.split('.').pop() : ''
    return tokenize(copyText, language || ext || '')
  }, [syntax, copyText, language, label])
  const firstLine = Number.isFinite(startLine) ? Math.max(1, Math.trunc(startLine)) : 1

  const highlightSet = useMemo(() => {
    if (!highlight?.length) return null
    return new Set(highlight)
  }, [highlight])

  useEffect(() => {
    onCopyRef.current = onCopy
  }, [onCopy])

  useEffect(() => {
    setStatus(null)
    return () => {
      sequence.current++
    }
  }, [copyText])

  useEffect(() => {
    if (!status) return
    const timer = window.setTimeout(() => setStatus(null), 2000)
    return () => window.clearTimeout(timer)
  }, [status])

  useEffect(() => {
    const scroller = scrollRef.current
    const content = contentRef.current
    if (!scroller) return

    const checkOverflow = () => {
      const next =
        scroller.scrollWidth - scroller.clientWidth > 1 || scroller.scrollHeight - scroller.clientHeight > 1
      setScrollable((prev) => (prev === next ? prev : next))
    }

    if (typeof ResizeObserver === 'undefined') {
      checkOverflow()
      return
    }
    const observer = new ResizeObserver(checkOverflow)
    observer.observe(scroller)
    if (content) observer.observe(content)
    return () => observer.disconnect()
  }, [copyText, wrap, maxHeight, lineNumbers, firstLine])

  async function handleCopy() {
    if (!copyText) return
    const seq = ++sequence.current
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(copyText)
    } catch {
      if (seq !== sequence.current) return
      const node = codeRef.current
      if (node && typeof window !== 'undefined' && typeof document !== 'undefined') {
        const selection = window.getSelection()
        if (selection) {
          const range = document.createRange()
          range.selectNodeContents(node)
          selection.removeAllRanges()
          selection.addRange(range)
        }
      }
      setStatus({ text: copyText, kind: 'selected' })
      return
    }
    if (seq !== sequence.current) return
    setCopyCycles((n) => n + 1)
    setStatus({ text: copyText, kind: 'copied' })
    onCopyRef.current?.(copyText)
  }

  const activeStatus = status?.text === copyText ? status.kind : null
  const copied = activeStatus === 'copied'

  const maxLineNumber = firstLine + Math.max(0, lines.length - 1)
  const gutterDigits = Math.max(2, String(maxLineNumber).length)
  const gutterStyle = { '--ir-cb-gutter': `calc(${gutterDigits}ch + 26px)` } as CSSProperties

  const resolvedMaxHeight =
    typeof maxHeight === 'number'
      ? Number.isFinite(maxHeight) && maxHeight > 0
        ? `${maxHeight}px`
        : undefined
      : maxHeight
  const scrollStyle = resolvedMaxHeight ? { maxHeight: resolvedMaxHeight } : undefined

  // A file name already says which language it holds.
  const showLanguage = language && !label?.toLowerCase().endsWith('.' + language.toLowerCase())
  const regionName = label ?? (language ? `${language} code` : 'Code')
  const copyLabel = label ? `Copy ${label}` : 'Copy code'

  return (
    <div
      className="iris ir-code-block"
      role="group"
      aria-labelledby={label ? titleId : undefined}
      aria-label={label ? undefined : regionName}
    >
      <div className="ir-code-block-head">
        <div className="ir-code-block-meta">
          {label && (
            <span id={titleId} className="ir-code-block-label">
              {label}
            </span>
          )}
          {showLanguage && <span className="ir-code-block-lang">{language}</span>}
        </div>
        <button
          type="button"
          {...pressFeedback}
          className="ir-action ir-code-block-copy"
          aria-label={copyLabel}
          disabled={!copyText}
          onClick={handleCopy}
        >
          <span>
            <span className="ir-code-block-copy-icon" aria-hidden="true">
              {copied ? (
                <Check key={`check-${copyCycles}`} className="ir-change" size={14} />
              ) : (
                <Copy
                  key={`copy-${copyCycles}`}
                  className={copyCycles > 0 ? 'ir-change' : undefined}
                  size={14}
                />
              )}
            </span>
            <span className="ir-code-block-copy-text" aria-hidden="true">
              <span className="ir-code-block-copy-sizer">Copied</span>
              <span
                key={`${copied ? 'copied' : 'copy'}-${copyCycles}`}
                className={copyCycles > 0 ? 'ir-change' : undefined}
              >
                {copied ? 'Copied' : 'Copy'}
              </span>
            </span>
          </span>
        </button>
        <span role="status" className="ir-sr">
          {activeStatus === 'copied'
            ? 'Copied'
            : activeStatus === 'selected'
              ? 'Selection ready to copy'
              : ''}
        </span>
      </div>
      <div
        ref={scrollRef}
        className="ir-code-block-scroll"
        tabIndex={scrollable ? 0 : undefined}
        role={scrollable ? 'region' : undefined}
        aria-label={scrollable ? regionName : undefined}
        style={scrollStyle}
      >
        <pre ref={contentRef} className="ir-code-block-pre" data-wrap={wrap || undefined}>
          <code
            ref={codeRef}
            className="ir-code-block-code"
            data-numbers={lineNumbers || undefined}
            style={lineNumbers ? gutterStyle : undefined}
          >
            <CodeLines
              lines={lines}
              tokens={tokens}
              firstLine={firstLine}
              lineNumbers={lineNumbers}
              highlightSet={highlightSet}
              renderLine={renderLine}
            />
          </code>
        </pre>
      </div>
    </div>
  )
}
