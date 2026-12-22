import { useEffect, useState } from 'react'
import Copy from 'lucide-react/icons/copy'
import Check from 'lucide-react/icons/check'
import { pressFeedback } from '../kit/press'

// Safari only allows a clipboard write during the click itself, so hand it the pending text.
function writeLater(source: Promise<string>) {
  if (typeof ClipboardItem === 'undefined') return source.then((value) => navigator.clipboard.writeText(value))
  const blob = source.then((value) => new Blob([value], { type: 'text/plain' }))
  return navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
}

export default function CopyButton({
  text,
  label = 'Copy code',
  compact = false,
  onPrefetch,
}: {
  text: string | (() => string | Promise<string>)
  label?: string
  compact?: boolean
  onPrefetch?: () => void
}) {
  const [copies, setCopies] = useState(0)
  // An open menu hides everything around each live region one by one, so only the
  // button in use is live. The library shows a hundred of them.
  const [live, setLive] = useState(false)
  const result = copies ? 'Copied' : label
  useEffect(() => {
    if (!copies) return
    const timer = setTimeout(() => setCopies(0), 1800)
    return () => clearTimeout(timer)
  }, [copies])

  async function copy() {
    const source = typeof text === 'function' ? text() : text
    try {
      if (typeof source === 'string') await navigator.clipboard.writeText(source)
      else await writeLater(source)
      setCopies((n) => n + 1)
    } catch {
      const value = await Promise.resolve(source).catch(() => '')
      if (value) window.prompt('Select and copy', value)
    }
  }

  return (
    <button
      {...pressFeedback}
      className={compact ? 'icon-action copy-icon' : 'copy-button'}
      onClick={copy}
      title={compact ? label : undefined}
      onPointerEnter={onPrefetch}
      onPointerDown={() => {
        onPrefetch?.()
        if (!live) setLive(true)
      }}
      onFocus={() => {
        onPrefetch?.()
        setLive(true)
      }}
      onBlur={() => setLive(false)}
      aria-live={live || copies > 0 ? 'polite' : undefined}
    >
      {copies ? <Check key={copies} size={15} /> : <Copy size={15} />}
      {compact ? (
        <span className="ir-sr">{result}</span>
      ) : (
        <span className="copy-label">
          <span aria-hidden>{label}</span>
          <span key={copies}>{result}</span>
        </span>
      )}
    </button>
  )
}
