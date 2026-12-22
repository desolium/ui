import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { marked } from 'marked'
import hljs from 'highlight.js/lib/core'
import typescript from 'highlight.js/lib/languages/typescript'
import html from 'highlight.js/lib/languages/xml'
import css from 'highlight.js/lib/languages/css'
import bash from 'highlight.js/lib/languages/bash'
import type { Plugin } from 'vite'
import { docList, type Page, type Section } from '../src/catalog.ts'
import pkg from '../package.json' with { type: 'json' }
const { name, version } = pkg

hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('xml', html)
hljs.registerLanguage('css', css)
hljs.registerLanguage('bash', bash)

// The only HTML source is checked-in project documentation. Keep parsing and
// syntax highlighting in the build so the UI never needs a Markdown runtime.
function compile(markdown: string): Page {
  const tokens = marked.lexer(markdown).filter((token) => token.type !== 'space')
  const [title, summary, ...body] = tokens
  if (title?.type !== 'heading' || title.depth !== 1 || summary?.type !== 'paragraph')
    throw new Error('Expected a title and summary')
  const sections: Section[] = []
  for (const token of body) {
    if (token.type === 'heading' && token.depth === 2) {
      sections.push({
        title: token.text,
        id: token.text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/-$/, ''),
        blocks: [],
      })
      continue
    }
    const section = sections.at(-1)
    if (!section) throw new Error('Expected a section heading in ' + title.text)
    if (token.type === 'code') {
      const language = token.lang || 'text'
      const source = token.text
      const html = hljs.getLanguage(language)
        ? hljs.highlight(source, { language }).value
        : source.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      section.blocks.push({ kind: 'code', language, source, html })
    } else {
      // The mobile prop layout stacks cells. Keep actual defaults distinct from
      // required props and empty defaults when the column header is out of view.
      if (token.type === 'table' && section.id === 'props') {
        for (const row of token.rows) {
          const value = row[2]
          if (value.text === 'Required') continue
          if (value.text === '—') {
            value.tokens = marked.Lexer.lexInline('<span class="no-default">—</span>')
          } else {
            value.tokens.unshift(
              ...marked.Lexer.lexInline('<span class="default-label" aria-hidden="true">Default </span>')
            )
          }
        }
      }
      const content = marked.parser([token])
      const html =
        token.type === 'table'
          ? '<div class="table-scroll" role="region" tabindex="0" aria-label="' +
            section.id.replaceAll('-', ' ') +
            '">' +
            content +
            '</div>'
          : content
      section.blocks.push({ kind: 'content', html })
    }
  }
  return { title: title.text, summary: summary.text, sections, markdown }
}

const moduleId = 'virtual:iris-pages'
const loadersId = 'virtual:iris-page-loaders'
const pagePrefix = 'virtual:iris-page/'
const summariesId = 'virtual:iris-summaries'
const cardsId = 'virtual:iris-cards'
const docs = docList.map((entry) => ({ ...entry, markdown: '/docs/' + entry.file + '.md' }))
const docByFile = new Map(docs.map((doc) => [doc.file, doc]))
function readPages() {
  return Object.fromEntries(docs.map((doc) => [doc.route, compile(readFileSync('.' + doc.markdown, 'utf8'))]))
}
function assets(pages: Record<string, Page>) {
  const all = docs.map((doc) => ({
    ...doc,
    description: pages[doc.route].summary,
    ...('symbol' in doc ? { import: 'import { ' + doc.symbol + " } from '" + name + "'" } : {}),
  }))
  const components = all.filter((item) => 'symbol' in item)
  const guides = all.filter((item) => !('symbol' in item))
  const registry = { name, version, download: '/iris.tgz', styles: name + '/styles.css', components, guides }
  const links = (items: typeof all) =>
    items.map((item) => '- [' + item.name + '](' + item.markdown + '): ' + item.description).join('\n')
  const index =
    [
      '# Iris',
      '> React 19 components, TypeScript declarations and styles for dark and light interfaces. Resolve paths against the origin serving this file.',
      '## Installation',
      '- [Package archive](/iris.tgz): Save as iris.tgz, then run npm install ./iris.tgz.\n- [Registry](/registry.json): Exports, categories and paths.\n- [Complete reference](/llms-full.txt): All guides and components.',
      '## Guides',
      links(guides),
      '## Components',
      links(components),
    ].join('\n\n') + '\n'
  const files = new Map<string, string | Buffer>([
    ['/registry.json', JSON.stringify(registry, null, 2) + '\n'],
    ['/llms.txt', index],
    [
      '/llms-full.txt',
      index +
        '\n' +
        Object.values(pages)
          .map((p) => p.markdown)
          .join('\n---\n\n'),
    ],
    ['/iris.tgz', readFileSync('node_modules/.cache/iris/iris.tgz')],
  ])
  for (const doc of docs) files.set(doc.markdown, pages[doc.route].markdown)
  return files
}

export function documentation(): Plugin {
  let pages = readPages()
  return {
    name: 'iris-documentation',
    resolveId: (id) =>
      id === moduleId || id === loadersId || id === summariesId || id === cardsId || id.startsWith(pagePrefix)
        ? '\0' + id
        : null,
    load(id) {
      if (id.endsWith('.md?example.tsx')) {
        const file = id.split('?')[0]
        this.addWatchFile(file)
        const example = compile(readFileSync(file, 'utf8')).sections[0]?.blocks[0]
        if (example?.kind !== 'code') throw new Error('Missing usage example in ' + file)
        return example.source.replaceAll("'@desolium/iris'", "'/src/kit/index.ts'")
      }
      if (id.startsWith('\0' + pagePrefix)) {
        const file = id.slice(('\0' + pagePrefix).length)
        const doc = docByFile.get(file)
        if (!doc) return
        this.addWatchFile(resolve('.' + doc.markdown))
        return 'export default ' + JSON.stringify(pages[doc.route])
      }
      if (id === '\0' + loadersId) {
        const entries = docs.map(
          (doc) => JSON.stringify(doc.route) + ': () => import(' + JSON.stringify(pagePrefix + doc.file) + ')'
        )
        return 'export default {' + entries.join(',') + '}'
      }
      if (id === '\0' + summariesId) {
        for (const doc of docs) this.addWatchFile(resolve('.' + doc.markdown))
        const summaries = docs
          .filter((doc) => 'symbol' in doc)
          .map((doc) => {
            const page = pages[doc.route]
            if (page.sections[0]?.blocks[0]?.kind !== 'code') {
              throw new Error('Missing usage example for ' + doc.name)
            }
            return [doc.slug, page.summary]
          })
        return 'export default ' + JSON.stringify(Object.fromEntries(summaries))
      }
      if (id !== '\0' + moduleId && id !== '\0' + cardsId) return
      for (const doc of docs) this.addWatchFile(resolve('.' + doc.markdown))
      if (id === '\0' + cardsId) {
        const cards = docs
          .filter((doc) => 'symbol' in doc)
          .map((doc) => {
            const page = pages[doc.route]
            if (page.sections[0]?.blocks[0]?.kind !== 'code') {
              throw new Error('Missing usage example for ' + doc.name)
            }
            return [doc.slug, page.markdown]
          })
        return 'export default ' + JSON.stringify(Object.fromEntries(cards))
      }
      return 'export default ' + JSON.stringify(pages)
    },
    generateBundle() {
      for (const [path, source] of assets(pages))
        this.emitFile({ type: 'asset', fileName: path.slice(1), source })
    },
    configureServer(server) {
      let files = assets(pages)
      server.watcher.on('change', (path) => {
        const changed = docs.find((doc) => resolve('.' + doc.markdown) === path)
        if (!changed) return
        // A half-written draft should not take the server down. Keep serving the last valid copy.
        try {
          pages = readPages()
          files = assets(pages)
          for (const virtualId of ['\0' + pagePrefix + changed.file, '\0' + summariesId, '\0' + cardsId, '\0' + moduleId]) {
            const mod = server.moduleGraph.getModuleById(virtualId)
            if (mod) server.moduleGraph.invalidateModule(mod)
          }
        } catch (error) {
          server.config.logger.error('[docs] ' + path + ': ' + (error as Error).message)
        }
      })
      server.middlewares.use((req, res, next) => {
        const [path, query = ''] = (req.url ?? '').split('?')
        // Examples are compiled from the same files. Leave module requests to Vite.
        if (query.includes('example.tsx')) return next()
        const content = files.get(path)
        if (content === undefined) return next()
        res.setHeader(
          'Content-Type',
          path.endsWith('.tgz')
            ? 'application/gzip'
            : path.endsWith('.json')
              ? 'application/json'
              : path.endsWith('.md')
                ? 'text/markdown; charset=utf-8'
                : 'text/plain; charset=utf-8'
        )
        res.end(content)
      })
    },
  }
}
