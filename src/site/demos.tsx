import { useEffect, useRef, useState } from 'react'
import Bell from 'lucide-react/icons/bell'
import Check from 'lucide-react/icons/check'
import Cloud from 'lucide-react/icons/cloud'
import Copy from 'lucide-react/icons/copy'
import LayoutGrid from 'lucide-react/icons/layout-grid'
import List from 'lucide-react/icons/list'
import Plus from 'lucide-react/icons/plus'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import Star from 'lucide-react/icons/star'
import { Button, SegmentedControl, Slider, Switch } from '../kit/controls'
import { Badge, Progress } from '../kit/feedback'

const modes = [
  { label: 'List', value: 'list', icon: <List size={16} /> },
  {
    label: 'Board',
    value: 'board',
    icon: (
      <svg viewBox="0 0 24 24" width={16} height={16} stroke="currentColor" fill="none" aria-hidden>
        <rect x="3" y="4" width="4" height="13" rx="1.4" />
        <rect x="10" y="4" width="4" height="16" rx="1.4" />
        <rect x="17" y="4" width="4" height="9" rx="1.4" />
      </svg>
    ),
  },
  { label: 'Grid', value: 'grid', icon: <LayoutGrid size={16} /> },
]
export function Segments() {
  return (
    <div style={{ maxWidth: 312, marginInline: 'auto' }}>
      <SegmentedControl label="View" options={modes} />
    </div>
  )
}
export function Badges() {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        gap: 8,
        flexWrap: 'wrap',
        containerType: 'inline-size',
      }}
    >
      <Badge status="ready" />
      <Badge status="building" />
      <Badge status="failed" />
    </div>
  )
}
export function Switches() {
  return (
    <div
      className="iris ir-group"
      role="group"
      aria-label="Project settings"
      style={{ maxWidth: 312, marginInline: 'auto' }}
    >
      <Switch icon={<Cloud size={18} />} label="Cloud sync" defaultChecked />
      <Switch icon={<Bell size={18} />} label="Build alerts" />
    </div>
  )
}
export function Level() {
  return (
    <div style={{ maxWidth: 312, marginInline: 'auto' }}>
      <Slider label="Intensity" defaultValue={64} unit="%" />
    </div>
  )
}

const buttonImport = "import { Button } from '@desolium/iris'"

export function Buttons() {
  const [build, setBuild] = useState<'ready' | 'building' | 'done'>('ready')
  const [starred, setStarred] = useState(false)
  const [copies, setCopies] = useState(0)
  useEffect(() => {
    if (build === 'ready') return
    const timer = setTimeout(
      () => setBuild(build === 'building' ? 'done' : 'ready'),
      build === 'building' ? 1100 : 1800
    )
    return () => clearTimeout(timer)
  }, [build])
  useEffect(() => {
    if (!copies) return
    const timer = setTimeout(() => setCopies(0), 1800)
    return () => clearTimeout(timer)
  }, [copies])
  async function copyImport() {
    try {
      await navigator.clipboard.writeText(buttonImport)
      setCopies((count) => count + 1)
    } catch {
      window.prompt('Copy this import', buttonImport)
    }
  }
  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
        maxWidth: 284,
        marginInline: 'auto',
      }}
    >
      <Button
        variant="primary"
        onClick={() => setBuild('building')}
        loading={build === 'building'}
        style={{ flex: '1 0 108px', paddingInline: 8 }}
        aria-live="polite"
      >
        <span key={build} className="ir-change">
          {build === 'ready' ? (
            <>
              <Plus size={16} />
              New build
            </>
          ) : build === 'building' ? (
            'Building'
          ) : (
            <>
              <Check size={16} />
              Done
            </>
          )}
        </span>
      </Button>
      <Button
        onClick={copyImport}
        title="Copy button import"
        style={{ flex: '1 0 88px', paddingInline: 8 }}
        aria-live="polite"
      >
        <span key={copies ? 'copied' : 'copy'} className="ir-change">
          {copies ? (
            <>
              <Check size={16} />
              Copied
            </>
          ) : (
            <>
              <Copy size={16} />
              Copy
            </>
          )}
        </span>
      </Button>
      <Button
        size="icon"
        aria-label="Favorite"
        aria-pressed={starred}
        onClick={() => setStarred((value) => !value)}
      >
        <Star size={18} fill={starred ? 'currentColor' : 'none'} />
      </Button>
    </div>
  )
}

export function ProgressDemo() {
  const [value, setValue] = useState(68)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function replay() {
    cancelAnimationFrame(frame.current)
    setValue(0)
    let last = 0
    const start = performance.now()
    const step = (now: number) => {
      const next = Math.min(100, Math.floor((now - start) / 25))
      if (next !== last) {
        last = next
        setValue(next)
      }
      if (next < 100) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }
  const label =
    value === 100
      ? 'Build complete'
      : value < 20
        ? 'Resolving packages'
        : value < 84
          ? 'Compiling shaders'
          : 'Bundling assets'
  return (
    <div className="iris ir-row" style={{ maxWidth: 312, marginInline: 'auto' }}>
      <Progress value={value} label={label} />
      <Button size="icon" aria-label="Replay progress" title="Replay progress" onClick={replay}>
        <RotateCcw size={16} />
      </Button>
      <span role="status" className="ir-sr">
        {value === 100 && 'Build complete'}
      </span>
    </div>
  )
}
