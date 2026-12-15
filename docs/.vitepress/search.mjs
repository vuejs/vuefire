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
