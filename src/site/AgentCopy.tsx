import { useCallback } from 'react'
import type { Entry } from '../catalog'
import CopyButton from './CopyButton'
import { getCachedCard, loadCard, prefetchCard } from './pages'

function formatPrompt(entry: Entry, markdown: string) {
  const base = window.location.origin
  return [
    `Use the Iris ${entry.symbol} component from @desolium/iris in this React 19 project.`,
    `If the package is missing, see ${base}/docs/guides/getting-started.md and download ${base}/iris.tgz.`,
    "Import '@desolium/iris/styles.css' once. Connect the component to the app's data and actions.",
    'Preserve keyboard behavior and reduced motion. Use the example below as a reference.',
    '',
    markdown,
  ].join('\n')
}

export function AgentCopy({
  entry,
  compact = false,
  markdown,
}: {
  entry: Entry
  compact?: boolean
  markdown?: string
}) {
  const getPrompt = useCallback(() => {
    const ready = markdown ?? getCachedCard(entry.slug)
    if (ready !== undefined) return formatPrompt(entry, ready)
    return loadCard(entry.slug).then((text) => formatPrompt(entry, text))
  }, [entry, markdown])

  const prefetch = useCallback(() => {
    if (markdown === undefined) prefetchCard(entry.slug)
  }, [entry.slug, markdown])

  return (
    <CopyButton
      text={getPrompt}
      compact={compact}
      onPrefetch={markdown === undefined ? prefetch : undefined}
      label={compact ? 'Copy ' + entry.name + ' for agent' : 'Copy for agent'}
    />
  )
}
