import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { languages, type LocaleKey } from './i18n'

// Each release has its own TypeDoc output. Only link to functions in this build.
const folder = fileURLToPath(
  new URL('../api/vuefire/functions/', import.meta.url)
)
export const functions = (existsSync(folder) ? readdirSync(folder) : [])
  .filter((file) => file.endsWith('.md'))
  .map((file) => ({
    name: file.slice(0, -3),
    // A struck-through heading can refer to just one overload (useFirebaseAuth).
    deprecated: /^## Deprecated\r?$/m.test(
      readFileSync(join(folder, file), 'utf8')
    ),
  }))

export function apiGroups(locale: LocaleKey) {
  const s = languages[locale]
  const groups = [
    {
      text: 'Firestore',
      match: /Firestore|^firestore|^use(Collection|Document)$/,
    },
    { text: 'Realtime Database', match: /[dD]atabase/ },
    { text: s.pages['/guide/auth'], match: /Auth|User/ },
    { text: 'Cloud Storage', match: /Storage/ },
    { text: 'App Check', match: /AppCheck/ },
    { text: s.pages['/guide/ssr'], match: /SSR|PendingPromises/ },
    { text: s.ui.core, match: /.*/ },
  ]
  return groups
    .map((group) => ({
      text: group.text,
      items: functions
        .filter(({ name }) => groups.find((g) => g.match.test(name)) === group)
        .sort(
          (a, b) =>
            Number(b.name.startsWith('use')) - Number(a.name.startsWith('use'))
        )
        .map(({ name, deprecated }) => ({
          text: deprecated ? name + ' (' + s.ui.deprecated + ')' : name,
          link: '/api/vuefire/functions/' + name,
        })),
    }))
    .filter((group) => group.items.length)
}

export function apiMarkdown(locale: LocaleKey) {
  const t = languages[locale].ui
  return [
    ...apiGroups(locale),
    {
      text: t.packages,
      items: ['vuefire', 'nuxt-vuefire'].map((text) => ({
        text,
        link: '/api/' + text + '/',
      })),
    },
  ]
    .map(
      (group) =>
        '## ' +
        group.text +
        '\n\n' +
        group.items
          .map(
            ({ text, link }) =>
              '- [' +
              text +
              '](' +
              link +
              (link.endsWith('/') ? '' : '.md') +
              ')'
          )
          .join('\n')
    )
    .join('\n\n')
}
