import { lazy, Suspense, type SyntheticEvent } from 'react'
import ArrowRight from 'lucide-react/icons/arrow-right'
import ArrowUp from 'lucide-react/icons/arrow-up'
import { docList } from '../catalog'
import { pressFeedback } from '../kit/press'
import { Bookmarks } from './Bookmarks'
import { Header, Logo } from './Header'
import Home from './Home'
import { Library } from './Library'
import { Sidebar } from './Navigation'
import { usePath } from './router'
import './actions.css'

const Docs = lazy(() => import('./Docs'))

// A press or keystroke should see the final layout, even on a newly opened page.
function finishEntry(event: SyntheticEvent) {
  if (!(event.target instanceof Element)) return
  for (let el: Element | null = event.target; el && el !== event.currentTarget; el = el.parentElement) {
    if (!el.classList.contains('layout-enter')) continue
    for (const animation of el.getAnimations()) {
      if (animation instanceof CSSAnimation && animation.animationName === 'iris-layout-in')
        animation.finish()
    }
  }
}

function Footer() {
  return (
    <footer className="wrap">
      <Logo />
      <nav aria-label="Resources">
        <a href="/docs/getting-started">Get started</a>
        <a href="/docs/motion">Motion</a>
        <a href="/agents">For agents</a>
        <a href="/registry.json">Registry</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="https://github.com/desolium/ui" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </nav>
      <a href="#top" className="back-top">
        Back to top <ArrowUp size={14} />
      </a>
    </footer>
  )
}

export default function App() {
  const path = usePath()
  const doc = docList.find((item) => item.route === path)
  const workspace = !!doc || path === '/components' || path === '/saved'

  return (
    <Bookmarks>
      <div className={workspace ? 'workspace' : 'site'}>
        <a href="#content" className="skip">
          Skip to content
        </a>
        <Header path={path} />
        <div className={workspace ? 'wrap workspace-body' : undefined}>
          {workspace && <Sidebar path={path} />}
          <main id="content" tabIndex={-1} onPointerDownCapture={finishEntry} onKeyDownCapture={finishEntry}>
            {path === '/' ? (
              <Home />
            ) : doc ? (
              <Suspense
                fallback={
                  <div className="loading" role="status">
                    Loading documentation…
                  </div>
                }
              >
                <Docs key={doc.route} doc={doc} />
              </Suspense>
            ) : workspace ? (
              <Library key={path} onlySaved={path === '/saved'} />
            ) : (
              <div className="wrap empty layout-enter">
                <h1>Page not found</h1>
                <a {...pressFeedback} href="/components" className="nav-cta">
                  Browse components <ArrowRight size={16} />
                </a>
              </div>
            )}
          </main>
        </div>
        <Footer />
      </div>
    </Bookmarks>
  )
}
