// VitePress serializes this function for the browser. Keep it self-contained.
/** @param {string} text */
export function tokenize(text) {
  // Keep MiniSearch's default word boundaries for Latin text and API names.
  const words = text.split(/[\n\r\p{Z}\p{P}]+/u)
  const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
  if (!cjk.test(text) || !Intl.Segmenter) return words

  const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)
  const segmenter = new Intl.Segmenter(japanese ? 'ja' : 'zh', {
    granularity: 'word',
  })
  return words.flatMap((word) =>
    cjk.test(word)
      ? Array.from(segmenter.segment(word), (part) => part.segment)
      : word
  )
}
