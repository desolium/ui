import { useEffect, useLayoutEffect, useState } from 'react'
import ArrowLeft from 'lucide-react/icons/arrow-left'
import ArrowRight from 'lucide-react/icons/arrow-right'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import ChevronDown from 'lucide-react/icons/chevron-down'
import ChevronRight from 'lucide-react/icons/chevron-right'
import FileText from 'lucide-react/icons/file-text'
import Link from 'lucide-react/icons/link'
import List from 'lucide-react/icons/list'
import CodeXml from 'lucide-react/icons/code-xml'
import Eye from 'lucide-react/icons/eye'
import * as Tabs from 'radix-ui/tabs'
import { AgentCopy } from './AgentCopy'
import { SelectionMarker } from './SelectionMarker'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import { docList, type DocBlock, type DocumentEntry, type Entry, type Page, type Section } from '../catalog'
import { Popover } from '../kit'
import { moveChoice } from '../kit/choice'
import { pressFeedback } from '../kit/press'
import { BookmarkButton } from './Bookmarks'
import CopyButton from './CopyButton'
import { DemoBoundary } from './DemoBoundary'
import { demos, room } from './more-demos'
import { getCachedPage, loadPage, prefetchPage } from './pages'
import './docs.css'

// Tools that read left to right deserve more room than a single field.
const wide = new Set<Entry['slug']>([
  'activity-feed',
  'annotator',
  'area-chart',
  'banner',
  'board',
  'carousel',
  'checklist',
  'code-block',
  'comment-thread',
  'data-table',
  'diff-view',
  'event-calendar',
  'filter-bar',
  'find-replace',
  'floating-panel',
  'gradient-editor',
  'histogram',
  'item-list',
  'json-viewer',
  'key-value-editor',
  'log-viewer',
  'markdown-editor',
  'mention-input',
  'path-bar',
  'prompt-composer',
  'scatter-plot',
  'settings-list',
  'sidebar',
  'split-view',
  'stat-card',
  'tab-bar',
  'table-of-contents',
  'task-progress',
  'timeline',
  'transform-box',
  'transport',
  'uptime-bar',
  'waveform',
])

function Code({ block }: { block: Extract<DocBlock, { kind: 'code' }> }) {
  return (
    <pre tabIndex={0} aria-label={block.language + ' code'}>
      <code dangerouslySetInnerHTML={{ __html: block.html }} />
    </pre>
  )
}

function Block({ block }: { block: DocBlock }) {
  if (block.kind === 'content')
    return <div className="prose" dangerouslySetInnerHTML={{ __html: block.html }} />
  return (
    <div className="codeblock">
      <div className="toolbar">
        <span>{block.language}</span>
        <CopyButton text={block.source} />
      </div>
      <Code block={block} />
    </div>
  )
}

function Preview({ entry, usage, markdown }: { entry: Entry; usage: Section; markdown: string }) {
  const [revision, reset] = useState(0)
  const [view, setView] = useState(location.hash === '#usage' ? 'code' : 'preview')
  const Demo = demos[entry.slug]
  const [example, ...notes] = usage.blocks

  useLayoutEffect(() => {
    function readFragment() {
      if (location.hash === '#usage') setView('code')
      if (location.hash === '#preview' || !location.hash) setView('preview')
    }
    window.addEventListener('hashchange', readFragment)
    return () => window.removeEventListener('hashchange', readFragment)
  }, [])

  function changeView(next: string) {
    setView(next)
    history.replaceState(history.state, '', next === 'code' ? '#usage' : '#preview')
  }

  return (
    <Tabs.Root className="playground" value={view} onValueChange={changeView} id="preview">
      <div className="toolbar" id={usage.id}>
        <Tabs.List
          className="example-tabs"
          aria-label={entry.name + ' example'}
          onKeyDownCapture={moveChoice}
        >
          <SelectionMarker value={view} />
          <Tabs.Trigger {...pressFeedback} value="preview">
            <Eye size={15} />
            <span>Preview</span>
          </Tabs.Trigger>
          <Tabs.Trigger {...pressFeedback} value="code">
            <CodeXml size={15} />
            <span>Code</span>
          </Tabs.Trigger>
        </Tabs.List>
        <div className="tools" key={view}>
          {view === 'preview' ? (
            <>
              <button
                {...pressFeedback}
                className="reset"
                aria-label="Reset preview"
                title="Reset preview"
                onClick={() => reset((n) => n + 1)}
              >
                <RotateCcw size={15} />
              </button>
              <AgentCopy entry={entry} markdown={markdown} />
            </>
          ) : (
            <>
              <CopyButton
                text={'import { ' + entry.symbol + " } from '@desolium/iris'"}
                label="Copy import"
              />
              {example.kind === 'code' && <CopyButton text={example.source} />}
            </>
          )}
        </div>
      </div>
      <Tabs.Content value="preview" forceMount className="live-preview layout-enter" tabIndex={-1}>
        <div className="stage">
          <div
            className="sample"
            key={revision}
            data-wide={wide.has(entry.slug) || undefined}
            style={{ minHeight: room[entry.slug] }}
          >
            <DemoBoundary>
              <Demo />
            </DemoBoundary>
          </div>
        </div>
      </Tabs.Content>
      <Tabs.Content value="code" className="codeblock layout-enter" tabIndex={-1}>
        {example.kind === 'code' && <Code block={example} />}
        {notes.length > 0 && (
          <div className="usage-notes">
            {notes.map((block, i) => (
              <Block block={block} key={i} />
            ))}
          </div>
        )}
      </Tabs.Content>
    </Tabs.Root>
  )
}

function Contents({ links }: { links: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      label="On this page"
      align="end"
      trigger={
        <button {...pressFeedback} className="contents" aria-label="On this page" title="On this page">
          <List size={17} />
          <span>On this page</span>
          <ChevronDown size={14} />
        </button>
      }
    >
      <nav className="link-menu" aria-label="On this page">
        {links.map((link) => (
          <a key={link.id} href={'#' + link.id} onClick={() => setOpen(false)}>
            {link.title}
          </a>
        ))}
      </nav>
    </Popover>
  )
}

function DocsView({ doc, page }: { doc: DocumentEntry; page: Page }) {
  const index = docList.indexOf(doc)
  const prev = docList[index - 1],
    next = docList[index + 1]
  const component = 'group' in doc ? doc : null
  const links = component
    ? [{ id: 'preview', title: 'Preview' }, { id: 'usage', title: 'Code' }, ...page.sections.slice(1)]
    : page.sections
  const sections = component ? page.sections.slice(1) : page.sections

  useLayoutEffect(() => {
    const position: unknown = history.state?.scroll
    if (typeof position === 'number') window.scrollTo(0, position)
    else document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [doc])

  return (
    <article className="doc layout-enter">
      <div className="doc-top">
        <div>
          {component ? (
            <>
              <a href="/components">Components</a>
              <ChevronRight size={14} />
              <a href={'/components?group=' + component.group}>{component.group}</a>
            </>
          ) : (
            <a href="/docs/getting-started">Docs</a>
          )}
        </div>
        <div className="doc-actions">
          <Contents links={links} />
          <a
            className="markdown-link"
            href={'/docs/' + doc.file + '.md'}
            target="_blank"
            rel="noreferrer"
            aria-label="Open Markdown"
            title="Open Markdown"
          >
            <FileText size={16} />
            <span>Markdown</span>
            <ArrowUpRight size={14} />
          </a>
          {component ? (
            <BookmarkButton entry={component} />
          ) : (
            <CopyButton text={page.markdown} label="Copy Markdown" compact />
          )}
        </div>
      </div>
      <h1>{page.title}</h1>
      <p className="lede">{page.summary}</p>
      {component && <Preview entry={component} usage={page.sections[0]} markdown={page.markdown} />}
      {sections.map((section) => (
        <section className="reference" key={section.id} id={section.id}>
          <h2>
            <a href={'#' + section.id}>
              {section.title}
              <Link size={16} />
            </a>
          </h2>
          {section.blocks.map((block, i) => (
            <Block block={block} key={i} />
          ))}
        </section>
      ))}
      <nav aria-label="Adjacent documentation" className="doc-pager">
        {prev && (
          <a
            href={prev.route}
            onPointerEnter={() => prefetchPage(prev.route)}
            onFocus={() => prefetchPage(prev.route)}
          >
            <ArrowLeft size={16} />
            <span>
              <small>Previous</small>
              {prev.name}
            </span>
          </a>
        )}
        {next && (
          <a
            href={next.route}
            onPointerEnter={() => prefetchPage(next.route)}
            onFocus={() => prefetchPage(next.route)}
          >
            <span>
              <small>Next</small>
              {next.name}
            </span>
            <ArrowRight size={16} />
          </a>
        )}
      </nav>
    </article>
  )
}

export default function Docs({ doc }: { doc: DocumentEntry }) {
  const cached = getCachedPage(doc.route)
  const [loaded, setLoaded] = useState<{ route: string; page: Page } | null>(null)
  const page = cached ?? (loaded?.route === doc.route ? loaded.page : null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (page) return
    let cancelled = false
    void loadPage(doc.route).then(
      (next) => {
        if (!cancelled) setLoaded({ route: doc.route, page: next })
      },
      () => {
        if (!cancelled) setFailed(true)
      }
    )
    return () => {
      cancelled = true
    }
  }, [doc.route, page])

  if (!page && failed) {
    return (
      <div className="loading" role="alert">
        The documentation did not load.{' '}
        <button {...pressFeedback} className="copy-button" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    )
  }

  if (!page) {
    return (
      <div className="loading" role="status">
        Loading documentation…
      </div>
    )
  }

  return <DocsView doc={doc} page={page} />
}
