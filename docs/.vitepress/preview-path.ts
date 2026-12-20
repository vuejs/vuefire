// Resolve explicit links in TypeDoc comments relative to this preview channel.
export function previewPath(href: string, site: URL) {
  if (!/^(?:https?:)?\/\//i.test(href)) return href
  const url = URL.parse(href, site)
  if (url?.origin !== site.origin) return href
  const path = url.pathname.startsWith(site.pathname)
    ? url.pathname.slice(site.pathname.length)
    : url.pathname
  return '/' + path.replace(/^\/+/, '') + url.search + url.hash
}
