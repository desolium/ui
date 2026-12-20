import cards from 'virtual:iris-cards'
import type { Entry } from '../catalog'
import CopyButton from './CopyButton'

export function AgentCopy({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const base = window.location.origin
  const prompt = [
    `Use the Iris ${entry.symbol} component from @desolium/iris in this React 19 project.`,
    `If the package is missing, see ${base}/docs/guides/getting-started.md and download ${base}/iris.tgz.`,
    "Import '@desolium/iris/styles.css' once. Connect the component to the app's data and actions.",
    'Preserve keyboard behavior and reduced motion. Use the example below as a reference.',
    '',
    cards[entry.slug],
  ].join('\n')
  return (
    <CopyButton
      text={prompt}
      compact={compact}
      label={compact ? 'Copy ' + entry.name + ' for agent' : 'Copy for agent'}
    />
  )
}
