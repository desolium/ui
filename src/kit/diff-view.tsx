import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import UnfoldVertical from 'lucide-react/icons/unfold-vertical'
import { pressFeedback } from './press'

export type DiffViewMode = 'unified' | 'split'

export interface DiffViewProps {
  before: string
  after: string
  label?: string
  view?: DiffViewMode
  context?: number
  beforeLabel?: string
  afterLabel?: string
}

interface SeqOp {
  type: 'equal' | 'remove' | 'add'
  aIndex?: number
  bIndex?: number
}

interface WordSpan {
  text: string
  changed: boolean
}

interface DiffLine {
  type: 'equal' | 'remove' | 'add'
  oldLine?: number
  newLine?: number
  text: string
  spans?: WordSpan[]
}

interface SplitRow {
  left: DiffLine | null
  right: DiffLine | null
}

type DiffBlock =
  | { kind: 'lines'; id: string; lines: DiffLine[]; splitRows: SplitRow[] }
  | { kind: 'fold'; id: string; lines: DiffLine[]; splitRows: SplitRow[] }

const SPLIT_MIN_WIDTH = 480
const EXACT_LINE_BUDGET = 4000
const MYERS_MAX_D = 1200
const MAX_WORD_DIFF_PAIRS = 240

function splitLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n?/g, '\n')
  if (normalized === '') return []
  const body = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized
  return body.split('\n')
}

function myers(
  a: readonly string[],
  b: readonly string[],
  aStart: number,
  bStart: number,
  maxD: number
): SeqOp[] | null {
  const N = a.length
  const M = b.length
  const max = Math.min(N + M, maxD)
  const v = new Int32Array(2 * max + 3)
  const offset = max + 1
  const trace: Int32Array[] = []

  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(offset - d, offset + d + 1))
    for (let k = -d; k <= d; k += 2) {
      let x: number
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
        x = v[offset + k + 1]
      } else {
        x = v[offset + k - 1] + 1
      }
      let y = x - k
      while (x < N && y < M && a[x] === b[y]) {
        x++
        y++
      }
      v[offset + k] = x
      if (x >= N && y >= M) {
        const ops: SeqOp[] = []
        let cx = N
        let cy = M
        for (let step = d; step >= 0; step--) {
          const snap = trace[step]
          const ck = cx - cy
          if (step === 0) {
            while (cx > 0 && cy > 0) {
              cx--
              cy--
              ops.push({ type: 'equal', aIndex: aStart + cx, bIndex: bStart + cy })
            }
            break
          }
          const prevK =
            ck === -step || (ck !== step && snap[ck - 1 + step] < snap[ck + 1 + step])
              ? ck + 1
              : ck - 1
          const prevX = snap[prevK + step]
          const prevY = prevX - prevK
          while (cx > prevX && cy > prevY) {
            cx--
            cy--
            ops.push({ type: 'equal', aIndex: aStart + cx, bIndex: bStart + cy })
          }
          if (cx === prevX) {
            ops.push({ type: 'add', bIndex: bStart + prevY })
          } else {
            ops.push({ type: 'remove', aIndex: aStart + prevX })
          }
          cx = prevX
          cy = prevY
        }
        ops.reverse()
        return ops
      }
    }
  }
  return null
}

function uniqueAnchors(a: readonly string[], b: readonly string[]): [number, number][] {
  const aIndex = new Map<string, number>()
  for (let i = 0; i < a.length; i++) {
    aIndex.set(a[i], aIndex.has(a[i]) ? -1 : i)
  }
  const bIndex = new Map<string, number>()
  for (let j = 0; j < b.length; j++) {
    bIndex.set(b[j], bIndex.has(b[j]) ? -1 : j)
  }
  const pairs: [number, number][] = []
  for (let i = 0; i < a.length; i++) {
    if (aIndex.get(a[i]) !== i) continue
    const bj = bIndex.get(a[i])
    if (bj !== undefined && bj >= 0) pairs.push([i, bj])
  }
  if (!pairs.length) return []

  const tails: number[] = []
  const tailPos: number[] = []
  const prev = new Int32Array(pairs.length).fill(-1)
  for (let i = 0; i < pairs.length; i++) {
    const val = pairs[i][1]
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (tails[mid] < val) lo = mid + 1
      else hi = mid
    }
    tails[lo] = val
    tailPos[lo] = i
    if (lo > 0) prev[i] = tailPos[lo - 1]
  }
  const lis: [number, number][] = []
  let idx = tailPos[tails.length - 1]
  while (idx !== -1) {
    lis.push(pairs[idx])
    idx = prev[idx]
  }
  lis.reverse()
  return lis
}

function diffRange(
  a: readonly string[],
  b: readonly string[],
  aStart: number,
  bStart: number,
  maxD: number,
  allowAnchors: boolean
): { ops: SeqOp[]; degraded: boolean } {
  const N = a.length
  const M = b.length
  let prefix = 0
  while (prefix < N && prefix < M && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  while (
    suffix < N - prefix &&
    suffix < M - prefix &&
    a[N - 1 - suffix] === b[M - 1 - suffix]
  ) {
    suffix++
  }

  const ops: SeqOp[] = []
  for (let i = 0; i < prefix; i++) {
    ops.push({ type: 'equal', aIndex: aStart + i, bIndex: bStart + i })
  }

  const aMid = a.slice(prefix, N - suffix)
  const bMid = b.slice(prefix, M - suffix)
  const midAStart = aStart + prefix
  const midBStart = bStart + prefix
  let degraded = false

  if (aMid.length === 0) {
    for (let j = 0; j < bMid.length; j++) ops.push({ type: 'add', bIndex: midBStart + j })
  } else if (bMid.length === 0) {
    for (let i = 0; i < aMid.length; i++) ops.push({ type: 'remove', aIndex: midAStart + i })
  } else {
    let midOps: SeqOp[] | null = null
    if (aMid.length + bMid.length <= EXACT_LINE_BUDGET) {
      midOps = myers(aMid, bMid, midAStart, midBStart, maxD)
    }
    if (midOps) {
      for (const op of midOps) ops.push(op)
    } else if (allowAnchors) {
      const anchors = uniqueAnchors(aMid, bMid)
      anchors.push([aMid.length, bMid.length])
      let pa = 0
      let pb = 0
      for (const [na, nb] of anchors) {
        if (na > pa || nb > pb) {
          const gapA = aMid.slice(pa, na)
          const gapB = bMid.slice(pb, nb)
          if (gapA.length + gapB.length <= 1600) {
            const sub = diffRange(gapA, gapB, midAStart + pa, midBStart + pb, 600, false)
            for (const op of sub.ops) ops.push(op)
            if (sub.degraded) degraded = true
          } else {
            let gp = 0
            while (gp < gapA.length && gp < gapB.length && gapA[gp] === gapB[gp]) gp++
            let gs = 0
            while (
              gs < gapA.length - gp &&
              gs < gapB.length - gp &&
              gapA[gapA.length - 1 - gs] === gapB[gapB.length - 1 - gs]
            ) {
              gs++
            }
            for (let i = 0; i < gp; i++) {
              ops.push({ type: 'equal', aIndex: midAStart + pa + i, bIndex: midBStart + pb + i })
            }
            for (let i = gp; i < gapA.length - gs; i++) {
              ops.push({ type: 'remove', aIndex: midAStart + pa + i })
            }
            for (let j = gp; j < gapB.length - gs; j++) {
              ops.push({ type: 'add', bIndex: midBStart + pb + j })
            }
            for (let i = 0; i < gs; i++) {
              ops.push({
                type: 'equal',
                aIndex: midAStart + pa + gapA.length - gs + i,
                bIndex: midBStart + pb + gapB.length - gs + i,
              })
            }
            degraded = true
          }
        }
        if (na < aMid.length && nb < bMid.length) {
          ops.push({ type: 'equal', aIndex: midAStart + na, bIndex: midBStart + nb })
        }
        pa = na + 1
        pb = nb + 1
      }
    } else {
      for (let i = 0; i < aMid.length; i++) ops.push({ type: 'remove', aIndex: midAStart + i })
      for (let j = 0; j < bMid.length; j++) ops.push({ type: 'add', bIndex: midBStart + j })
      degraded = true
    }
  }

  for (let i = 0; i < suffix; i++) {
    ops.push({
      type: 'equal',
      aIndex: aStart + N - suffix + i,
      bIndex: bStart + M - suffix + i,
    })
  }
  return { ops, degraded }
}

function diffWords(
  beforeLine: string,
  afterLine: string
): { beforeSpans: WordSpan[]; afterSpans: WordSpan[] } | null {
  if (beforeLine.length > 500 || afterLine.length > 500) return null
  const aTokens = beforeLine.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? []
  const bTokens = afterLine.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? []
  if (aTokens.length + bTokens.length > 240) return null
  const res = diffRange(aTokens, bTokens, 0, 0, 160, false)
  if (res.degraded) return null

  let sharedChars = 0
  let sharedNonWs = 0
  for (const op of res.ops) {
    if (op.type === 'equal' && op.aIndex !== undefined) {
      const tok = aTokens[op.aIndex]
      sharedChars += tok.length
      if (/\S/.test(tok)) sharedNonWs += tok.length
    }
  }
  const totalChars = beforeLine.length + afterLine.length
  if (sharedNonWs === 0 || totalChars === 0 || (2 * sharedChars) / totalChars < 0.25) {
    return null
  }

  const pushSpan = (list: WordSpan[], text: string, changed: boolean) => {
    const last = list[list.length - 1]
    if (last && last.changed === changed) last.text += text
    else list.push({ text, changed })
  }

  const beforeSpans: WordSpan[] = []
  const afterSpans: WordSpan[] = []
  for (const op of res.ops) {
    if (op.type === 'equal' && op.aIndex !== undefined && op.bIndex !== undefined) {
      pushSpan(beforeSpans, aTokens[op.aIndex], false)
      pushSpan(afterSpans, bTokens[op.bIndex], false)
    } else if (op.type === 'remove' && op.aIndex !== undefined) {
      pushSpan(beforeSpans, aTokens[op.aIndex], true)
    } else if (op.type === 'add' && op.bIndex !== undefined) {
      pushSpan(afterSpans, bTokens[op.bIndex], true)
    }
  }
  return { beforeSpans, afterSpans }
}

function buildDiff(beforeText: string, afterText: string, context: number) {
  const beforeLines = splitLines(beforeText)
  const afterLines = splitLines(afterText)

  if (
    beforeLines.length === afterLines.length &&
    beforeLines.every((line, i) => line === afterLines[i])
  ) {
    return {
      identical: true,
      added: 0,
      removed: 0,
      degraded: false,
      maxLine: Math.max(beforeLines.length, afterLines.length, 1),
      blocks: [] as DiffBlock[],
    }
  }

  const { ops, degraded } = diffRange(beforeLines, afterLines, 0, 0, MYERS_MAX_D, true)

  // Group into alternating runs of unchanged lines and change hunks (removes before adds).
  type Run =
    | { kind: 'equal'; lines: DiffLine[] }
    | { kind: 'change'; removes: DiffLine[]; adds: DiffLine[] }

  const runs: Run[] = []
  let added = 0
  let removed = 0
  let wordPairs = 0

  let i = 0
  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      const lines: DiffLine[] = []
      while (i < ops.length && ops[i].type === 'equal') {
        const op = ops[i]
        const ai = op.aIndex!
        const bi = op.bIndex!
        lines.push({
          type: 'equal',
          oldLine: ai + 1,
          newLine: bi + 1,
          text: beforeLines[ai],
        })
        i++
      }
      runs.push({ kind: 'equal', lines })
    } else {
      const removes: DiffLine[] = []
      const adds: DiffLine[] = []
      while (i < ops.length && ops[i].type !== 'equal') {
        const op = ops[i]
        if (op.type === 'remove') {
          const ai = op.aIndex!
          removes.push({ type: 'remove', oldLine: ai + 1, text: beforeLines[ai] })
          removed++
        } else {
          const bi = op.bIndex!
          adds.push({ type: 'add', newLine: bi + 1, text: afterLines[bi] })
          added++
        }
        i++
      }
      const pairCount = Math.min(removes.length, adds.length)
      if (!degraded) {
        for (let p = 0; p < pairCount && wordPairs < MAX_WORD_DIFF_PAIRS; p++) {
          const spans = diffWords(removes[p].text, adds[p].text)
          if (spans) {
            removes[p].spans = spans.beforeSpans
            adds[p].spans = spans.afterSpans
          }
          wordPairs++
        }
      }
      runs.push({ kind: 'change', removes, adds })
    }
  }

  const toEqualSplit = (lines: DiffLine[]): SplitRow[] =>
    lines.map((line) => ({ left: line, right: line }))

  const toChangeSplit = (removes: DiffLine[], adds: DiffLine[]): SplitRow[] => {
    const count = Math.max(removes.length, adds.length)
    const rows: SplitRow[] = []
    for (let k = 0; k < count; k++) {
      rows.push({ left: removes[k] ?? null, right: adds[k] ?? null })
    }
    return rows
  }

  const blocks: DiffBlock[] = []
  let seq = 0

  for (let r = 0; r < runs.length; r++) {
    const run = runs[r]
    if (run.kind === 'change') {
      blocks.push({
        kind: 'lines',
        id: `c-${seq++}`,
        lines: [...run.removes, ...run.adds],
        splitRows: toChangeSplit(run.removes, run.adds),
      })
      continue
    }

    const lines = run.lines
    const isLeading = r === 0
    const isTrailing = r === runs.length - 1
    let keepStart = 0
    let keepEnd = 0

    if (isLeading && !isTrailing) {
      keepEnd = Math.min(lines.length, context)
    } else if (isTrailing && !isLeading) {
      keepStart = Math.min(lines.length, context)
    } else if (!isLeading && !isTrailing) {
      if (lines.length > 2 * context) {
        keepStart = context
        keepEnd = context
      } else {
        keepStart = lines.length
      }
    } else {
      keepStart = lines.length
    }

    const hiddenCount = lines.length - keepStart - keepEnd
    const shouldFold = hiddenCount > 1 || (context === 0 && hiddenCount === 1)

    if (!shouldFold) {
      blocks.push({
        kind: 'lines',
        id: `e-${seq++}`,
        lines,
        splitRows: toEqualSplit(lines),
      })
    } else {
      if (keepStart > 0) {
        const startLines = lines.slice(0, keepStart)
        blocks.push({
          kind: 'lines',
          id: `e-${seq++}`,
          lines: startLines,
          splitRows: toEqualSplit(startLines),
        })
      }
      const hiddenLines = lines.slice(keepStart, lines.length - keepEnd)
      blocks.push({
        kind: 'fold',
        id: `f-${seq++}`,
        lines: hiddenLines,
        splitRows: toEqualSplit(hiddenLines),
      })
      if (keepEnd > 0) {
        const endLines = lines.slice(lines.length - keepEnd)
        blocks.push({
          kind: 'lines',
          id: `e-${seq++}`,
          lines: endLines,
          splitRows: toEqualSplit(endLines),
        })
      }
    }
  }

  return {
    identical: false,
    added,
    removed,
    degraded,
    maxLine: Math.max(beforeLines.length, afterLines.length, 1),
    blocks,
  }
}

function renderLineContent(line: DiffLine) {
  if (!line.spans) return line.text === '' ? <br /> : line.text
  return line.spans.map((span, idx) => {
    if (!span.changed) return <span key={idx}>{span.text}</span>
    if (line.type === 'add') {
      return (
        <ins key={idx} className="ir-diff-view-mark">
          {span.text}
        </ins>
      )
    }
    return (
      <del key={idx} className="ir-diff-view-mark">
        {span.text}
      </del>
    )
  })
}

export function DiffView({
  before,
  after,
  label,
  view = 'unified',
  context = 3,
  beforeLabel,
  afterLabel,
}: DiffViewProps) {
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())
  const [wide, setWide] = useState(false)
  const [scrollable, setScrollable] = useState(false)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const [focusBlock, setFocusBlock] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const safeBefore = typeof before === 'string' ? before : ''
  const safeAfter = typeof after === 'string' ? after : ''
  const safeContext = Number.isFinite(context) ? Math.max(0, Math.floor(context)) : 3

  const diff = useMemo(
    () => buildDiff(safeBefore, safeAfter, safeContext),
    [safeBefore, safeAfter, safeContext]
  )

  useEffect(() => {
    setExpanded(new Set())
    setFocusBlock(null)
    setAnnouncement('')
  }, [safeBefore, safeAfter, safeContext])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const updateWidth = () => {
      const next = root.clientWidth >= SPLIT_MIN_WIDTH
      setWide((prev) => (prev === next ? prev : next))
    }
    updateWidth()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateWidth)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  const splitActive = view === 'split' && wide

  useEffect(() => {
    const scroller = scrollRef.current
    const body = bodyRef.current
    if (!scroller || diff.identical) {
      setScrollable(false)
      return
    }
    const checkOverflow = () => {
      const next =
        scroller.scrollWidth - scroller.clientWidth > 1 ||
        scroller.scrollHeight - scroller.clientHeight > 1
      setScrollable((prev) => (prev === next ? prev : next))
    }
    checkOverflow()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(checkOverflow)
    observer.observe(scroller)
    if (body) observer.observe(body)
    return () => observer.disconnect()
  }, [diff, splitActive, expanded])

  useEffect(() => {
    if (!focusBlock) return
    const target = rowRefs.current.get(focusBlock)
    if (target) target.focus({ preventScroll: true })
    setFocusBlock(null)
  }, [focusBlock, expanded])

  function expandBlock(id: string, count: number) {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    setFocusBlock(id)
    const noun = count === 1 ? 'line' : 'lines'
    setAnnouncement(`Shown ${count} unchanged ${noun}`)
  }

  const digits = Math.max(2, String(diff.maxLine).length)
  const numStyle = { '--ir-dv-num': `calc(${digits}ch + 12px)` } as CSSProperties

  const leftTitle = beforeLabel ?? 'Before'
  const rightTitle = afterLabel ?? 'After'
  const hasCustomSides = Boolean(beforeLabel || afterLabel)
  const showHeader = Boolean(label) || !diff.identical || hasCustomSides
  const regionName = label ?? 'Diff'
  const summaryLabel = `${diff.added} added, ${diff.removed} removed`

  return (
    <div
      ref={rootRef}
      className="iris ir-diff-view"
      role="group"
      aria-labelledby={label ? titleId : undefined}
      aria-label={label ? undefined : regionName}
    >
      {showHeader && (
        <div className="ir-diff-view-head">
          <div className="ir-diff-view-meta">
            {label && (
              <span id={titleId} className="ir-diff-view-label">
                {label}
              </span>
            )}
            {!splitActive && hasCustomSides && (
              <span className="ir-diff-view-sides">
                {leftTitle} → {rightTitle}
              </span>
            )}
          </div>
          {!diff.identical && (
            <div className="ir-diff-view-summary" aria-label={summaryLabel}>
              {diff.degraded && <span className="ir-diff-view-note">Simplified</span>}
              {diff.added > 0 && (
                <span className="ir-diff-view-stat" data-kind="add" aria-hidden="true">
                  +{diff.added}
                </span>
              )}
              {diff.removed > 0 && (
                <span className="ir-diff-view-stat" data-kind="remove" aria-hidden="true">
                  {'\u2212'}
                  {diff.removed}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {diff.identical ? (
        <div className="ir-diff-view-empty" role="status">
          No changes
        </div>
      ) : (
        <>
          {splitActive && (
            <div className="ir-diff-view-columns">
              <span className="ir-diff-view-col">{leftTitle}</span>
              <span className="ir-diff-view-col">{rightTitle}</span>
            </div>
          )}
          <div
            ref={scrollRef}
            className="ir-diff-view-scroll"
            tabIndex={scrollable ? 0 : undefined}
            role={scrollable ? 'region' : undefined}
            aria-label={scrollable ? regionName : undefined}
          >
            <div
              ref={bodyRef}
              className="ir-diff-view-body"
              data-view={splitActive ? 'split' : 'unified'}
              style={numStyle}
            >
              {diff.blocks.map((block) => {
                const isFold = block.kind === 'fold'
                const isOpen = !isFold || expanded.has(block.id)

                if (!isOpen) {
                  const count = block.lines.length
                  const noun = count === 1 ? 'line' : 'lines'
                  return (
                    <button
                      key={block.id}
                      type="button"
                      {...pressFeedback}
                      className="ir-diff-view-fold"
                      onClick={() => expandBlock(block.id, count)}
                    >
                      <span className="ir-contact ir-diff-view-fold-label">
                        <UnfoldVertical size={13} aria-hidden="true" />
                        Show {count} unchanged {noun}
                      </span>
                    </button>
                  )
                }

                if (splitActive) {
                  return block.splitRows.map((row, idx) => (
                    <div
                      key={`${block.id}-s-${idx}`}
                      ref={
                        isFold && idx === 0
                          ? (node) => {
                              if (node) rowRefs.current.set(block.id, node)
                              else rowRefs.current.delete(block.id)
                            }
                          : undefined
                      }
                      tabIndex={isFold && idx === 0 ? -1 : undefined}
                      className="ir-diff-view-split-row"
                      data-revealed={isFold || undefined}
                    >
                      {row.left ? (
                        <div className="ir-diff-view-cell" data-kind={row.left.type}>
                          <span
                            className="ir-diff-view-num"
                            data-line={row.left.oldLine ?? ''}
                            aria-hidden="true"
                          />
                          <span className="ir-diff-view-sign">
                            {row.left.type === 'remove' && (
                              <>
                                <span aria-hidden="true">{'\u2212'}</span>
                                <span className="ir-sr">removed </span>
                              </>
                            )}
                          </span>
                          <span className="ir-diff-view-code">{renderLineContent(row.left)}</span>
                        </div>
                      ) : (
                        <div className="ir-diff-view-cell" data-empty="true" aria-hidden="true" />
                      )}
                      {row.right ? (
                        <div className="ir-diff-view-cell" data-kind={row.right.type}>
                          <span
                            className="ir-diff-view-num"
                            data-line={row.right.newLine ?? ''}
                            aria-hidden="true"
                          />
                          <span className="ir-diff-view-sign">
                            {row.right.type === 'add' && (
                              <>
                                <span aria-hidden="true">+</span>
                                <span className="ir-sr">added </span>
                              </>
                            )}
                          </span>
                          <span className="ir-diff-view-code">{renderLineContent(row.right)}</span>
                        </div>
                      ) : (
                        <div className="ir-diff-view-cell" data-empty="true" aria-hidden="true" />
                      )}
                    </div>
                  ))
                }

                return block.lines.map((line, idx) => (
                  <div
                    key={`${block.id}-u-${idx}`}
                    ref={
                      isFold && idx === 0
                        ? (node) => {
                            if (node) rowRefs.current.set(block.id, node)
                            else rowRefs.current.delete(block.id)
                          }
                        : undefined
                    }
                    tabIndex={isFold && idx === 0 ? -1 : undefined}
                    className="ir-diff-view-row"
                    data-kind={line.type}
                    data-revealed={isFold || undefined}
                  >
                    <span className="ir-diff-view-gutter">
                      <span
                        className="ir-diff-view-num"
                        data-line={line.oldLine ?? ''}
                        aria-hidden="true"
                      />
                      <span
                        className="ir-diff-view-num"
                        data-line={line.newLine ?? ''}
                        aria-hidden="true"
                      />
                      <span className="ir-diff-view-sign">
                        {line.type === 'add' ? (
                          <>
                            <span aria-hidden="true">+</span>
                            <span className="ir-sr">added </span>
                          </>
                        ) : line.type === 'remove' ? (
                          <>
                            <span aria-hidden="true">{'\u2212'}</span>
                            <span className="ir-sr">removed </span>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span className="ir-diff-view-code">{renderLineContent(line)}</span>
                  </div>
                ))
              })}
            </div>
          </div>
          <span role="status" className="ir-sr">
            {announcement}
          </span>
        </>
      )}
    </div>
  )
}
