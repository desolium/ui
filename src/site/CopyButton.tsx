import { useEffect, useState } from 'react'
import Copy from 'lucide-react/icons/copy'
import Check from 'lucide-react/icons/check'
import { pressFeedback } from '../kit/press'

export default function CopyButton({
  text,
  label = 'Copy code',
  compact = false,
}: {
  text: string
  label?: string
  compact?: boolean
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
    try {
      await navigator.clipboard.writeText(text)
      setCopies((n) => n + 1)
    } catch {
      window.prompt('Select and copy', text)
    }
  }

  return (
    <button
      {...pressFeedback}
      className={compact ? 'icon-action copy-icon' : 'copy-button'}
      onClick={copy}
      title={compact ? label : undefined}
      onPointerEnter={() => setLive(true)}
      onFocus={() => setLive(true)}
      onBlur={() => setLive(false)}
      aria-live={live ? 'polite' : undefined}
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
