import { createRequire } from 'node:module'

// VitePress serializes this function for the browser. Keep it self-contained.
/** @param {string} text */
export function tokenize(text) {
  // Keep MiniSearch's default word boundaries for Latin text and API names.
  const words = text.split(/[\n\r\p{Z}\p{P}]+/u)
  const cjk = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+)/u
  if (!cjk.test(text)) return words

  // Keep whole phrases and index overlapping character pairs so words
  // inside unspaced text match even on browsers without Intl.Segmenter.
  return words.flatMap((word) =>
    word.split(cjk).flatMap((part) => {
      if (!part) return []
      if (!cjk.test(part)) return part
      const chars = Array.from(part)
      if (chars.length <= 2) return part
      return [part, ...chars.slice(1).map((char, i) => chars[i] + char)]
    })
  )
}

// VitePress 1.x exposes a separate virtual MiniSearch index per locale.
// Augment its serialized data before bundling, without downloading a second
// index in the browser or duplicating the English reference on disk.
/**
 * @param {string[]} names
 * @param {string} base
 * @param {Record<string,string>} labels
 * @returns {import('vitepress').Plugin}
 */
export function includeApiResults(names, base, labels) {
  const require = createRequire(import.meta.url)
  const MiniSearch = createRequire(require.resolve('vitepress/package.json'))(
    'minisearch'
  )
  return {
    name: 'vuefire:api-search',
    enforce: 'pre',
    transform(code, id) {
      const locale = /^\/@localSearchIndex([a-z]+)$/.exec(id)?.[1]
      if (!locale || locale === 'root' || !labels[locale]) return
      const index = MiniSearch.loadJSON(
        JSON.parse(code.replace(/^export default /, '')),
        {
          tokenize,
          fields: ['title', 'titles', 'text'],
          storeFields: ['title', 'titles'],
        }
      )
      for (const name of names) {
        index.add({
          id:
            base +
            'api/vuefire/functions/' +
            name +
            '.html#Function-' +
            name +
            '-',
          title: name + '()',
          titles: ['API · ' + labels[locale]],
          text: name,
        })
      }
      return 'export default ' + JSON.stringify(JSON.stringify(index))
    },
  }
}
