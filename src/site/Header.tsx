import { useEffect, useState } from 'react'
import Bookmark from 'lucide-react/icons/bookmark'
import BookOpen from 'lucide-react/icons/book-open'
import Box from 'lucide-react/icons/box'
import Download from 'lucide-react/icons/download'
import LayoutGrid from 'lucide-react/icons/layout-grid'
import Monitor from 'lucide-react/icons/monitor'
import Moon from 'lucide-react/icons/moon'
import Search from 'lucide-react/icons/search'
import Sun from 'lucide-react/icons/sun'
import Waves from 'lucide-react/icons/waves'
import { CommandMenu, Popover, SegmentedControl, Switch } from '../kit'
import { pressFeedback } from '../kit/press'
import { docList } from '../catalog'
import { Navigation } from './Navigation'
import { saved, save } from './preferences'
import { navigate } from './router'

export function Logo() {
  return (
    <a href="/" className="brand" aria-label="Iris home">
      <i />
      Iris
    </a>
  )
}

const commands = [
  {
    label: 'All components',
    group: 'Library',
    icon: <LayoutGrid size={16} />,
    onSelect: () => navigate('/components'),
  },
  {
    label: 'Saved components',
    group: 'Library',
    icon: <Bookmark size={16} />,
    onSelect: () => navigate('/saved'),
  },
  ...docList.map((item) => ({
    label: item.name,
    group: 'group' in item ? 'Components' : 'Docs',
    icon: 'group' in item ? <Box size={16} /> : <BookOpen size={16} />,
    keywords: 'group' in item ? [item.symbol, item.group, item.slug] : [item.slug],
    onSelect: () => navigate(item.route),
  })),
]

function QuickSearch() {
  const [search, setSearch] = useState(false)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return
      e.preventDefault()
      if (!search && document.querySelector('[role=dialog][data-state=open]')) return
      setSearch(!search)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [search])
  return (
    <CommandMenu
      open={search}
      onOpenChange={setSearch}
      items={commands}
      label="Search Iris"
      placeholder="Search components and docs…"
      trigger={
        <button
          {...pressFeedback}
          className="quick-search"
          aria-label="Search Iris"
          aria-keyshortcuts="Meta+k Control+k"
        >
          <Search size={17} />
          <span>Search</span>
          <kbd
            className="ir-key"
            aria-hidden
            data-shortcut={/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}
          />
        </button>
      }
    />
  )
}

const themes = [
  { value: 'light', label: 'Light', icon: <Sun size={14} /> },
  { value: 'dark', label: 'Dark', icon: <Moon size={14} /> },
  { value: 'system', label: 'Auto', icon: <Monitor size={14} /> },
]

function Appearance() {
  const [theme, setTheme] = useState(() => themes.find((t) => t.value === saved('theme'))?.value ?? 'dark')
  const [reduced, setReduced] = useState(() => saved('motion') === 'reduced')
  const Icon = theme === 'system' ? Monitor : theme === 'light' ? Sun : Moon

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: light)')
    const sync = () => {
      const light = theme === 'system' ? media.matches : theme === 'light'
      const nextTheme = light ? 'light' : 'dark'
      if (document.documentElement.dataset.theme !== nextTheme) {
        document.documentElement.dataset.theme = nextTheme
      }
      const nextColor = light ? '#f6f6f7' : '#030304'
      const meta = document.querySelector('meta[name=theme-color]')
      if (meta && meta.getAttribute('content') !== nextColor) meta.setAttribute('content', nextColor)
    }
    sync()
    save('theme', theme)
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [theme])
  useEffect(() => {
    const motion = reduced ? 'reduced' : 'full'
    if (document.documentElement.dataset.motion !== motion) {
      document.documentElement.dataset.motion = motion
    }
    save('motion', motion)
  }, [reduced])

  return (
    <Popover
      label="Appearance"
      align="end"
      trigger={
        <button
          {...pressFeedback}
          className="mode"
          aria-label="Appearance and motion"
          title="Appearance and motion"
        >
          <Icon key={theme} size={18} />
        </button>
      }
    >
      <div className="appearance">
        <span>Theme</span>
        <SegmentedControl label="Theme" options={themes} value={theme} onValueChange={setTheme} />
        <Switch
          label="Reduce motion"
          icon={<Waves size={16} />}
          checked={reduced}
          onCheckedChange={setReduced}
        />
        <p className="system-motion">Your device has reduced motion enabled.</p>
      </div>
    </Popover>
  )
}

export function Header({ path }: { path: string }) {
  return (
    <header className="mast">
      <div className="wrap head-inner">
        <Logo />
        <Navigation path={path} />
        <div className="nav-tools">
          <QuickSearch />
          <Appearance />
          <a
            {...pressFeedback}
            href="/iris.tgz"
            className="nav-cta"
            download
            aria-label="Download kit"
            title="Download kit"
          >
            <Download size={16} />
            <span>Download kit</span>
          </a>
        </div>
      </div>
    </header>
  )
}
