import type { CSSProperties } from 'react'
import ArrowRight from 'lucide-react/icons/arrow-right'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import BookOpen from 'lucide-react/icons/book-open'
import CornerDownLeft from 'lucide-react/icons/corner-down-left'
import MoveRight from 'lucide-react/icons/move-right'
import * as Tabs from 'radix-ui/tabs'
import { componentGroups, components } from '../catalog'
import { Accordion } from '../kit'
import { moveChoice } from '../kit/choice'
import { pressFeedback } from '../kit/press'
import CopyButton from './CopyButton'
import { Tile } from './Library'
import { SelectionMarker } from './SelectionMarker'
import { navigate, useQuery } from './router'
import './home.css'

function DesignGuides() {
  return (
    <section className="home-guides layout-enter" aria-label="Design guides">
      <a href="/docs/foundations">
        <span className="guide-art swatches" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <h2>
          Light and dark themes <ArrowUpRight size={16} />
        </h2>
        <p>Switch themes with one attribute. Use CSS variables to adjust color, spacing and corner radii.</p>
      </a>
      <a href="/docs/motion">
        <span className="guide-art" aria-hidden>
          <svg width="172" height="80" viewBox="0 0 172 80" fill="none">
            {Array.from({ length: 12 }, (_, i) => {
              const offset = 14 * Math.cos((i / 11) * Math.PI)
              return (
                <circle
                  key={i}
                  cx={24 + i * 11}
                  cy={39 + offset}
                  r="21"
                  stroke="currentColor"
                  fill={i === 11 ? 'currentColor' : 'none'}
                  style={{ '--sweep': -2 * offset + 'px', transitionDelay: i * 9 + 'ms' } as CSSProperties}
                  opacity={i === 11 ? 1 : (i + 1) / 14}
                />
              )
            })}
          </svg>
        </span>
        <h2>
          Motion and feedback <ArrowUpRight size={16} />
        </h2>
        <p>Sliders follow the pointer. Menus and labels ease into place and respect reduced motion.</p>
      </a>
      <a href="/docs/accessibility">
        <span className="guide-art keycaps" aria-hidden>
          <kbd>Tab</kbd>
          <kbd>
            <MoveRight size={20} />
          </kbd>
          <kbd>
            <CornerDownLeft size={18} />
          </kbd>
        </span>
        <h2>
          Keyboard navigation <ArrowUpRight size={16} />
        </h2>
        <p>Tab to a control, use the arrow keys to change a selection and press Escape to close a menu.</p>
      </a>
    </section>
  )
}

const installCommand = 'npm install ./iris.tgz'
const styleImport = "import '@desolium/iris/styles.css'"

function Setup() {
  const base = window.location.origin
  const prompt = [
    'Use Iris (@desolium/iris) in this React 19 project.',
    `Read ${base}/docs/guides/getting-started.md and ${base}/registry.json.`,
    `If Iris is missing, download ${base}/iris.tgz next to package.json and run npm install ./iris.tgz.`,
    "Import '@desolium/iris/styles.css' once. Use the registry to find each component's Markdown.",
    'Follow the examples, connect the controls to application state, and test keyboard navigation, both themes and reduced motion.',
  ].join('\n')

  return (
    <div className="home-setup layout-enter">
      <section className="setup-row" aria-labelledby="install-title">
        <div>
          <h2 id="install-title">Install Iris</h2>
          <p>
            Save{' '}
            <a href="/iris.tgz" download>
              iris.tgz
            </a>{' '}
            next to <code>package.json</code> in your React 19 project. Run the install command, then import the
            stylesheet in your app’s entry file.
          </p>
          <a className="home-link" href="/docs/getting-started">
            Read the setup guide <ArrowRight size={15} />
          </a>
        </div>
        <div className="install-steps">
          <div>
            <code>{installCommand}</code>
            <CopyButton text={installCommand} label="Copy install command" compact />
          </div>
          <div>
            <code>{styleImport}</code>
            <CopyButton text={styleImport} label="Copy stylesheet import" compact />
          </div>
        </div>
      </section>
      <section className="setup-row" aria-labelledby="agents-title">
        <div>
          <h2 id="agents-title">For coding agents</h2>
          <p>
            Copy the setup prompt for your project. For a specific control, use <strong>Copy for agent</strong>{' '}
            on its example to include the props, code and keyboard behavior.
          </p>
          <div className="agent-actions">
            <CopyButton text={prompt} label="Copy setup prompt" />
            <a className="home-link" href="/agents">
              Agent guide <ArrowRight size={15} />
            </a>
          </div>
        </div>
        <div className="agent-files">
          <a href="/registry.json">
            <code>registry.json</code>Component exports and paths <ArrowUpRight size={16} />
          </a>
          <a href="/llms.txt">
            <code>llms.txt</code>Index of components and guides <ArrowUpRight size={16} />
          </a>
          <a href="/llms-full.txt">
            <code>llms-full.txt</code>Full reference and examples <ArrowUpRight size={16} />
          </a>
        </div>
      </section>
    </div>
  )
}

function ComponentExplorer() {
  const groupName = useQuery().get('group')
  const active = componentGroups.find((group) => group.name === groupName) ?? componentGroups[0]

  function selectGroup(name: string) {
    const url = new URL(location.href)
    if (name === componentGroups[0].name) url.searchParams.delete('group')
    else url.searchParams.set('group', name)
    if (url.href !== location.href) navigate(url.href, true)
  }

  return (
    <section className="featured" id="components" aria-labelledby="components-title">
      <div className="explorer-head layout-enter">
        <h2 id="components-title">Live components</h2>
        <a className="home-link" href="/components">
          View all {components.length} <ArrowRight size={15} />
        </a>
      </div>
      <Tabs.Root value={active.name} onValueChange={selectGroup}>
        <Tabs.List className="explorer-tabs" aria-label="Component groups" onKeyDownCapture={moveChoice}>
          <SelectionMarker value={active.name} />
          {componentGroups.map(({ name }) => (
            <Tabs.Trigger key={name} value={name} {...pressFeedback}>
              <span>{name}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {componentGroups.map(({ name, items }) => (
          <Tabs.Content key={name} value={name} tabIndex={-1}>
            <div className="gallery layout-enter">
              {items.map((entry) => (
                <Tile key={entry.slug} entry={entry} heading="h3" />
              ))}
            </div>
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </section>
  )
}

const questions = [
  {
    value: 'included',
    label: 'What’s included in the kit?',
    content: (
      <>
        Iris includes {components.length} React components, TypeScript declarations and a stylesheet for both
        themes. Each component has a live example, a props table and notes on keyboard controls and motion.
      </>
    ),
  },
  {
    value: 'install',
    label: 'How do I install Iris in an existing app?',
    content: (
      <>
        Use React 19 and React DOM 19.{' '}
        <a href="/iris.tgz" download>
          Download the package
        </a>{' '}
        into the folder that contains <code>package.json</code>, run <code>{installCommand}</code> and import{' '}
        <code>@desolium/iris/styles.css</code> once. Keep the archive if your lockfile refers to it.
      </>
    ),
  },
  {
    value: 'styling',
    label: 'Do I need Tailwind or an animation library?',
    content: (
      <>
        No. Iris uses plain CSS for styling and motion. You can override the <code>--iris-*</code> variables in
        your own stylesheet. The <a href="/docs/foundations">foundations guide</a> lists the colors, spacing and
        type sizes.
      </>
    ),
  },
  {
    value: 'themes',
    label: 'How do I switch between light and dark themes?',
    content: (
      <>
        Set <code>data-theme="light"</code> or <code>data-theme="dark"</code> on the document’s{' '}
        <code>html</code> element. This keeps dialogs and menus in the same theme as the rest of the page.
      </>
    ),
  },
  {
    value: 'motion',
    label: 'Can I turn off motion?',
    content: (
      <>
        Yes. Iris respects the device’s reduced motion setting. To provide the same option in your app, set{' '}
        <code>data-motion="reduced"</code> on the <code>html</code> element. Focus rings and status messages
        stay visible.
      </>
    ),
  },
  {
    value: 'agents',
    label: 'What does a coding agent receive?',
    content: (
      <>
        The <strong>Copy for agent</strong> action copies installation instructions and the component’s Markdown
        to your clipboard. Paste it into your coding tool. If it runs on another machine, follow the{' '}
        <a href="/agents">agent guide</a> to share the package and reference files.
      </>
    ),
  },
]

function Questions() {
  return (
    <section className="home-questions layout-enter" aria-labelledby="questions-title">
      <h2 id="questions-title">Common questions</h2>
      <Accordion items={questions} />
    </section>
  )
}

export default function Home() {
  return (
    <div className="wrap home">
      <header className="intro layout-enter">
        <h1>React components for creative tools</h1>
        <p>
          Try {components.length} live components. Each comes with a TypeScript example and a prompt for your
          coding agent.
        </p>
        <div className="hero-actions">
          <a {...pressFeedback} className="site-btn primary" href="/components">
            Browse components <ArrowRight size={16} />
          </a>
          <a {...pressFeedback} className="site-btn" href="/docs/getting-started">
            <BookOpen size={16} /> Get started
          </a>
        </div>
      </header>
      <DesignGuides />
      <Setup />
      <ComponentExplorer />
      <Questions />
    </div>
  )
}
