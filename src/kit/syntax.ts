// A small tokenizer for short samples. It reads words and punctuation, not grammar,
// and leaves anything it does not know as plain text.
export type SyntaxKind = 'comment' | 'string' | 'number' | 'keyword' | 'function' | 'type' | 'property'

export interface SyntaxToken {
  text: string
  kind?: SyntaxKind
}

type Family = 'script' | 'python' | 'shell' | 'json' | 'css' | 'markup'

const FAMILIES: Record<Family, string> = {
  script:
    'typescript ts tsx mts cts javascript js jsx mjs cjs java kotlin kt swift c h cpp c++ csharp cs c# go rust rs php dart scala glsl hlsl wgsl',
  python: 'python py ruby rb yaml yml toml',
  shell: 'shell bash sh zsh fish terminal console dockerfile',
  json: 'json jsonc json5',
  css: 'css scss less',
  markup: 'html xml svg vue markup',
}
const FAMILY_OF = new Map(
  Object.entries(FAMILIES).flatMap(([family, names]) =>
    names.split(' ').map((name) => [name, family as Family] as const)
  )
)

const KEYWORDS: Partial<Record<Family, Set<string>>> = {
  script: new Set(
    (
      'abstract as async await break case catch class const continue debugger declare default defer delete do else ' +
      'enum export extends false final finally fn for from func function get go if impl implements import in infer ' +
      'instanceof interface is keyof let loop match mod module mut namespace new nil null of override package private ' +
      'protected pub public readonly return satisfies self set static struct super switch this throw trait true try ' +
      'type typeof undefined uniform unsafe use using var void where while with yield bool boolean int float double ' +
      'string number unknown never any vec2 vec3 vec4 mat3 mat4'
    ).split(' ')
  ),
  python: new Set(
    (
      'and as assert async await begin break case class continue def del do elif else elsif end ensure except False ' +
      'false finally for from global if import in is lambda match module nil None nonlocal not null or pass raise ' +
      'require rescue return self True true try unless until when while with yield'
    ).split(' ')
  ),
  shell: new Set(
    (
      'case do done elif else esac exec exit export fi for function if in local return set source then until while ' +
      'FROM RUN COPY ADD ENV ARG WORKDIR EXPOSE CMD ENTRYPOINT USER VOLUME'
    ).split(' ')
  ),
  json: new Set(['true', 'false', 'null']),
}

// With the m flag, $ is the end of a line. An open comment runs to the end of the sample.
const END = String.raw`(?![\s\S])`
// An apostrophe inside a word, as in "don't", never opens a string.
const QUOTED = String.raw`"(?:\\.|[^"\\\n])*"?|(?<![\p{L}\p{N}_])'(?:\\.|[^'\\\n])*'?`
const NUMBER = String.raw`\b(?:0[xob][\da-f_]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)[a-z%]*`
const WORD = String.raw`[\p{L}_$][\p{L}\p{N}_$]*`
const pattern = (...parts: [string, string][]) =>
  new RegExp(parts.map(([name, source]) => `(?<${name}>${source})`).join('|'), 'gimu')

// Built on first use, so a page without colored code never pays for them.
const PATTERNS: Record<Family, () => RegExp> = {
  script: () =>
    pattern(
      ['comment', String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|${END})`],
      ['string', QUOTED + '|`(?:\\\\[\\s\\S]|[^`\\\\])*`?'],
      ['number', NUMBER],
      ['word', WORD]
    ),
  python: () =>
    pattern(
      ['comment', String.raw`#[^\n]*`],
      [
        'string',
        String.raw`"""[\s\S]*?(?:"""|${END})|'''[\s\S]*?(?:'''|${END})|\b[rbfu]{1,2}(?:"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|` +
          QUOTED,
      ],
      ['number', NUMBER],
      ['property', String.raw`@[\w.]+|(?<=^[ \t]*(?:- )?)[\w.-]+(?=:(?:\s|$))`],
      ['word', WORD]
    ),
  shell: () =>
    pattern(
      ['comment', String.raw`(?<=^|\s)#[^\n]*`],
      ['string', QUOTED],
      ['property', String.raw`\$\{[^}\n]*\}|\$[\w@#?*!-]+|(?<=\s)--?[a-z][\w-]*`],
      ['function', String.raw`(?<=^[ \t]*(?:\$ )?|[|;&]\s*)[a-z][\w.-]*(?=\s|$)`],
      ['word', WORD]
    ),
  json: () =>
    pattern(
      ['comment', String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|${END})`],
      ['property', String.raw`"(?:\\.|[^"\\\n])*"(?=\s*:)`],
      ['string', QUOTED],
      ['number', '-?' + NUMBER],
      ['word', WORD]
    ),
  css: () =>
    pattern(
      ['comment', String.raw`\/\*[\s\S]*?(?:\*\/|${END})`],
      ['string', QUOTED],
      ['keyword', String.raw`@[\w-]+|![a-z]+`],
      ['property', String.raw`--[\w-]+|(?<=[{;]\s*)[a-z][\w-]*(?=\s*:)`],
      ['number', String.raw`#[\da-f]{3,8}\b(?=[^{]*[;}])|-?(?:\d*\.)?\d+(?:%|[a-z]+)?`],
      ['function', String.raw`[a-z-]+(?=\()`],
      ['type', String.raw`[.#][a-z_][\w-]*`],
      ['word', String.raw`[a-z][\w-]*`]
    ),
  markup: () =>
    pattern(
      ['comment', String.raw`<!--[\s\S]*?(?:-->|${END})`],
      ['keyword', String.raw`(?<=<\/?)[a-z][\w:.-]*`],
      ['string', String.raw`(?<==\s*)(?:"[^"]*"?|'[^']*'?)`],
      ['property', String.raw`(?<=\s)[a-z:@][\w:.-]*(?=\s*=\s*["'])`],
      ['function', String.raw`&[#\w]+;`]
    ),
}

const built = new Map<Family, RegExp>()
function patternOf(family: Family) {
  const regex = built.get(family) ?? PATTERNS[family]()
  built.set(family, regex)
  regex.lastIndex = 0
  return regex
}

// These are also common names. They read as keywords only in front of another word.
const SOFT = new Set('as from get go is loop match mod module of package set type use'.split(' '))

function wordKind(family: Family, source: string, word: string, end: number): SyntaxKind | undefined {
  const after = source.slice(end, end + 48)
  const isMember = family === 'script' && source[end - word.length - 1] === '.'
  if (KEYWORDS[family]?.has(word) && !isMember && (!SOFT.has(word) || /^\s+[\p{L}\p{N}_$'"*{[]/u.test(after)))
    return 'keyword'
  if (family !== 'script' && family !== 'python') return
  if (/^\s*(?:<[^<>\n]*>)?\(/.test(after)) return 'function'
  if (/^\p{Lu}/u.test(word) && /\p{Ll}/u.test(word)) return 'type'
}

/** Splits source into lines of tokens, or returns null for an unknown language. */
export function highlight(source: string, language: string): SyntaxToken[][] | null {
  const family = FAMILY_OF.get(language.trim().toLowerCase())
  if (!family) return null
  const lines: SyntaxToken[][] = [[]]
  function appendPart(part: string, kind?: SyntaxKind) {
    if (!part) return
    const line = lines[lines.length - 1]
    const previous = line[line.length - 1]
    if (previous && previous.kind === kind) previous.text += part
    else line.push({ text: part, kind })
  }
  function push(text: string, kind?: SyntaxKind) {
    if (!text.includes('\n')) {
      appendPart(text, kind)
      return
    }
    const parts = text.split('\n')
    for (let i = 0; i < parts.length; i++) {
      if (i) lines.push([])
      appendPart(parts[i], kind)
    }
  }
  let from = 0
  for (const match of source.matchAll(patternOf(family))) {
    const text = match[0]
    if (!text) continue
    const idx = match.index
    const end = idx + text.length
    const groups = match.groups!
    let name = ''
    for (const key in groups) {
      if (groups[key] !== undefined) {
        name = key
        break
      }
    }
    if (idx > from) push(source.slice(from, idx))
    const kind =
      name === 'word'
        ? wordKind(family, source, text, end)
        : family === 'shell' && name === 'function' && KEYWORDS.shell?.has(text)
          ? 'keyword'
          : (name as SyntaxKind)
    push(text, kind)
    from = end
  }
  if (from < source.length) push(source.slice(from))
  return lines
}
