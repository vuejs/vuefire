// Filter before VitePress reads the guide, including its search index and Markdown exports.
export function selectGuide(markdown, channel, path) {
  let section
  const output = []
  for (const line of markdown.split('\n')) {
    const marker = /^<!-- (stable|next|end) -->\r?$/.exec(line)?.[1]
    if (!marker) {
      if (!section || section === channel) output.push(line)
    } else if (marker === 'end' && section) {
      section = undefined
    } else if (marker !== 'end' && !section) {
      section = marker
    } else throw Error('Unexpected ' + marker + ' marker in ' + path)
  }
  if (section) throw Error('Unclosed ' + section + ' marker in ' + path)
  return output.join('\n')
}
