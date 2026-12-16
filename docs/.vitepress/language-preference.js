// Inlined in the document head. Only the language menus change the preference.
;(() => {
  const locales = document.currentScript.dataset.locales.split(' ')
  const key = 'vuefire-docs-language'
  document.addEventListener('click', (event) => {
    if (
      !(event.target instanceof Element) ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    const link = event.target.closest(
      '.VPNavBarTranslations a, .VPNavBarExtra .translations a, .VPNavScreenTranslations a'
    )
    if (!link || link.origin !== location.origin) return

    const prefix = link.pathname.split('/')[1]
    try {
      localStorage.setItem(key, locales.includes(prefix) ? prefix : 'root')
    } catch {
      // The link still works when the browser blocks storage.
    }
  })

  // Respect direct links, including English guides and the API reference.
  if (location.pathname !== '/') return
  let locale
  try {
    locale = localStorage.getItem(key)
  } catch {
    return
  }
  if (!locales.includes(locale)) {
    const preferences = navigator.languages?.length
      ? navigator.languages
      : [navigator.language]
    locale = preferences
      .map((language) => language.toLowerCase().split('-')[0])
      .map((code) => (code === 'en' ? 'root' : code))
      .find((code) => locales.includes(code))
  }
  if (locale && locale !== 'root') {
    location.replace('/' + locale + '/' + location.search + location.hash)
  }
})()
