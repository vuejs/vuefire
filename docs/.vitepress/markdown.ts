import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MarkdownRenderer, PageData, Plugin, SiteConfig } from 'vitepress'
import { version } from '../../package.json'
import { version as nuxtVersion } from '../../packages/nuxt/package.json'
import { apiMarkdown } from './api'
import { englishPath, localeOf, languages } from './i18n'
import { headDescription, ogUrl } from './meta'
import { isCurrentPage, pageUrl } from './seo'
import { previewPath } from './preview-path'

const sources = new Map<string, string>()
let renderer: MarkdownRenderer
const summaries = new Map<string, string>()
const sections = {
  guide: 'Vue',
  playground: 'Playground',
  nuxt: 'Nuxt',
  cookbook: 'Cookbook',
  api: 'API reference',
}

// Translated headings keep the English ID with `%{#id}%`, so links and the
// language menu land on the same section in every language.
const headingId = /\s*%\{#[\w-]+\}%\s*$/

// A home page in another language is a landing page, without a Markdown copy.
const isLocaleHome = (path: string) =>
  localeOf(path) !== 'root' && englishPath(path) === 'index.md'

// VitePress has expanded @include regions and removed frontmatter at this point.
export function captureMarkdown(md: MarkdownRenderer) {
  renderer = md
  // The regular build still displays the stable setup followed by unreleased changes.
  md.core.ruler.before('block', 'vuefire-versions', (state) => {
    const path = state.env.relativePath
    // In a combined build keep development steps available but out of the stable path.
    if (path && /^(guide|nuxt)\/getting-started\.md$/.test(englishPath(path))) {
      state.src = state.src.replace(
        /^<!-- next -->\r?\n([\s\S]*?)^<!-- end -->/gm,
        '::: details ' + languages[localeOf(path)].ui.build + '\n$1\n:::'
      )
    }
    state.src = state.src.replace(/^<!-- (?:next|stable|end) -->\r?$/gm, '')
  })
  md.core.ruler.before('block', 'vuefire-markdown', ({ src, env }) => {
    if (env.relativePath && !env.isExcerpt) sources.set(env.relativePath, src)
  })
  // Keep the ID syntax out of the permalink label.
  md.core.ruler.before('anchor', 'vuefire-heading-id', ({ tokens }) => {
    tokens.forEach((token, i) => {
      if (token.type === 'heading_open')
        tokens[i + 1].content = tokens[i + 1].content.replace(headingId, '')
    })
  })
}

// TypeDoc repeats headings like "Returns" under different members. Match the
// full heading path, using VitePress's actual IDs for formatted and repeated names.
function apiSections(markdown: string) {
  const tokens = renderer.parse(markdown, {})
  const parents: string[] = []
  const sections = new Map<string, string>()
  tokens.forEach((token, i) => {
    if (token.type !== 'heading_open') return
    const level = Number(token.tag.slice(1))
    parents.length = level - 1
    parents.push(tokens[i + 1].content)
    const id = token.attrGet('id')
    if (id) sections.set(JSON.stringify(parents), '#' + id)
  })
  return sections
}

export function apiSectionLinks(source: string, target: string) {
  const destination = apiSections(target)
  const links: Record<string, string> = {}
  for (const [path, hash] of apiSections(source)) {
    const other = destination.get(path) ?? ''
    if (hash !== other) links[hash] = other
  }
  return Object.keys(links).length ? links : undefined
}

// Versioned exports travel with the preview, which can use any host or port.
// Keep canonical metadata and the regular site's absolute links unchanged.
const preview = Boolean(process.env.VUEFIRE_DOCS_CHANNEL)
const site = new URL(ogUrl)
function exportLink(href: string) {
  return preview ? href.slice(site.origin.length) : href
}

export function linkMarkdown(page: PageData) {
  const path = page.relativePath
  if (!isCurrentPage(path) || isLocaleHome(path)) return
  page.frontmatter.markdownPath = '/' + path
  const href = exportLink(new URL(path, ogUrl).href)
  page.frontmatter.head.push(
    ['link', { rel: 'alternate', type: 'text/markdown', href }],
    [
      'link',
      {
        rel: 'describedby',
        type: 'text/plain',
        href: exportLink(new URL('llms.txt', ogUrl).href),
      },
    ]
  )
  summaries.set(path, `- [${page.title}](${href}): ${page.description}`)
}

// In dev, Vite normally treats .md as a Vue module. Serve only pages already
// rendered by VitePress, using the same conversion as the production build.
export const markdownPreview: Plugin = {
  name: 'vuefire-markdown-preview',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.endsWith('.md?vuefire-markdown')) return next()
      const path = req.url.slice(1).split('?')[0]
      const source = sources.get(path)
      if (!source || !isCurrentPage(path)) {
        res.statusCode = 404
        return res.end()
      }
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
      res.end(toMarkdown(path, source))
    })
  },
}

// Fragments use VitePress's case-sensitive heading IDs, so link to the HTML
// for a specific section and to the Markdown for a whole page.
function resolveLink(path: string, href: string) {
  if (preview) href = previewPath(href, site)
  const url = /^\/(?!\/)/.test(href)
    ? new URL(href.slice(1), ogUrl)
    : new URL(href, new URL(path, ogUrl))
  if (!url.href.startsWith(ogUrl)) return href
  if (url.hash)
    return exportLink(
      pageUrl(url.pathname.slice(site.pathname.length)) + url.search + url.hash
    )
  if (url.pathname.endsWith('/')) url.pathname += 'index.md'
  return exportLink(url.href)
}

function toMarkdown(path: string, source: string) {
  // TypeDoc adds breadcrumbs before the page heading.
  if (path.startsWith('api/')) source = source.slice(source.search(/^# /m))

  if (englishPath(path) === 'api/index.md')
    source = source.replace('<ApiExplorer />', apiMarkdown(localeOf(path)))
  if (englishPath(path) === 'playground/index.md')
    source = source.replace(
      '<TodoDemo />',
      '[' + languages[localeOf(path)].ui.open + '](./#Playground)'
    )
  const lines: string[] = []
  let example: number | undefined
  let inCode = false
  for (const line of source.trim().split('\n')) {
    if (line.startsWith('```')) {
      inCode = !inCode
      if (inCode && example !== undefined) {
        lines.push(
          example++ === 0 ? '**Realtime Database**' : '**Firestore**',
          ''
        )
      }
      const label = line.match(/ \[(.+)\]$/)
      if (label) lines.push('**' + label[1] + '**', '')
      lines.push(line.replace(/\{[\d,-]+\}| \[.+\]$/g, ''))
    } else if (inCode) {
      lines.push(line)
    } else if (line.startsWith('<FirebaseExample')) {
      example = 0
    } else if (line === '</FirebaseExample>') {
      if (example !== 2)
        throw new Error('Expected two database examples in ' + path)
      example = undefined
    } else if (line.startsWith(':::')) {
      // Keep the meaning of callouts, using the custom title when there is one.
      const callout = line.match(
        /^:::+\s*(tip|info|note|warning|danger|caution|details)\b\s*(.*)$/
      )
      if (callout) {
        const [, kind, title] = callout
        lines.push(`**${title || kind[0].toUpperCase() + kind.slice(1)}**`, '')
      }
    } else if (!line && lines.at(-1) === '') {
      continue
    } else {
      // TypeDoc also emits bare site URLs in inherited API descriptions.
      const text = preview
        ? line.replace(/(^|\s)(https:\/\/\S+)/g, (match, space, href) => {
            const path = previewPath(href, site)
            return path === href
              ? match
              : space + '[' + path + '](' + path + ')'
          })
        : line
      lines.push(
        text
          .replace(headingId, '')
          .replace(/<(?:Firestore|Rtdb)Logo\b[^>]*\/> /g, '')
          .replace(
            /\]\(([^)\s]+)\)/g,
            (_, href) => '](' + resolveLink(path, href) + ')'
          )
      )
    }
  }
  if (inCode || example !== undefined || !lines[0]?.startsWith('# ')) {
    throw new Error('Invalid Markdown export for ' + path)
  }
  return lines.join('\n').trim() + '\n'
}

function createIndex(paths: string[]) {
  const lines = [
    '# VueFire',
    '',
    '> ' + headDescription,
    '',
    `VueFire ${version} and Nuxt VueFire ${nuxtVersion}.`,
    '',
  ]
  for (const [prefix, heading] of Object.entries(sections)) {
    lines.push('## ' + heading, '')
    for (const path of paths) {
      if (!path.startsWith(prefix + '/')) continue
      if (prefix === 'api' && !path.endsWith('/index.md')) continue
      lines.push(summaries.get(path)!)
    }
    lines.push('')
  }
  lines.push(
    '## Optional',
    '',
    `- [Complete documentation](${exportLink(ogUrl + 'llms-full.txt')}): All guides, recipes and API pages.`,
    ''
  )
  return lines.join('\n')
}

export async function writeMarkdown({ pages, outDir }: SiteConfig) {
  // Start each section with its introduction, then its setup guide. Keep generated symbols last.
  const order = ['index.md', ...Object.keys(sections)]
  const rank = (path: string) => {
    const section = order.indexOf(path.split('/')[0])
    const page = path.endsWith('/index.md')
      ? 0
      : path.endsWith('/getting-started.md')
        ? 1
        : 2
    return (section < 0 ? order.length : section) * 3 + page
  }
  const paths = pages
    .filter((path) => isCurrentPage(path) && !isLocaleHome(path))
    .sort()
    .sort((a, b) => rank(a) - rank(b))
  // The AI indexes list the English pages, the translations only get a Markdown copy.
  const english = paths.filter((path) => localeOf(path) === 'root')
  const index = createIndex(english)
  const documents = paths.map((path) => {
    const source = sources.get(path)
    if (source == null || !summaries.has(path))
      throw new Error('Missing page ' + path)
    const content = path === 'index.md' ? index : toMarkdown(path, source)
    return { path, content }
  })
  const full = documents
    .filter(({ path }) => localeOf(path) === 'root')
    .map(
      ({ path, content }) =>
        `${content}\nSource: ${exportLink(pageUrl(path))}\n`
    )
  await Promise.all([
    ...documents.map(({ path, content }) =>
      writeFile(join(outDir, path), content)
    ),
    writeFile(join(outDir, 'llms.txt'), index),
    writeFile(join(outDir, 'llms-full.txt'), full.join('\n---\n\n')),
  ])
}
