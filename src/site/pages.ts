import pageLoaders from 'virtual:iris-page-loaders'
import type { Entry, Page } from '../catalog'

const pageCache = new Map<string, Page>()
const pagePromises = new Map<string, Promise<Page>>()
const cardCache = new Map<string, string>()
const cardPromises = new Map<string, Promise<string>>()

export function getCachedPage(route: string): Page | undefined {
  return pageCache.get(route)
}

export function loadPage(route: string): Promise<Page> {
  const cached = pageCache.get(route)
  if (cached) return Promise.resolve(cached)
  let pending = pagePromises.get(route)
  if (!pending) {
    const loader = pageLoaders[route]
    if (!loader) return Promise.reject(new Error('Unknown documentation route: ' + route))
    pending = loader().then(
      ({ default: page }) => {
        pageCache.set(route, page)
        if (route.startsWith('/components/')) {
          cardCache.set(route.slice('/components/'.length), page.markdown)
        }
        return page
      },
      (error) => {
        pagePromises.delete(route)
        throw error
      }
    )
    pagePromises.set(route, pending)
  }
  return pending
}

export function prefetchPage(route: string) {
  if (!pageCache.has(route) && !pagePromises.has(route) && route in pageLoaders) {
    void loadPage(route).catch(() => {})
  }
}

export function getCachedCard(slug: Entry['slug']): string | undefined {
  return cardCache.get(slug) ?? pageCache.get('/components/' + slug)?.markdown
}

export function loadCard(slug: Entry['slug']): Promise<string> {
  const cached = getCachedCard(slug)
  if (cached !== undefined) return Promise.resolve(cached)
  let pending = cardPromises.get(slug)
  if (!pending) {
    pending = fetch('/docs/components/' + slug + '.md')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load documentation for ' + slug)
        return res.text()
      })
      .then((markdown) => {
        cardCache.set(slug, markdown)
        return markdown
      })
      .catch((error) => {
        cardPromises.delete(slug)
        throw error
      })
    cardPromises.set(slug, pending)
  }
  return pending
}

export function prefetchCard(slug: Entry['slug']) {
  if (getCachedCard(slug) === undefined && !cardPromises.has(slug)) {
    void loadCard(slug).catch(() => {})
  }
}
