// Inlined in the document head. Only the language menus change the preference.
;(() => {
  const locales = document.currentScript.dataset.locales.split(' ')
  const base = document.currentScript.dataset.base || '/'
  const key = 'vuefire-docs-language'
  function saveLanguage(event) {
    if (!(event.target instanceof Element) || event.altKey) return
    const link = event.target.closest(
      '.VPNavBarTranslations a, .VPNavBarExtra .translations a, .VPNavScreenTranslations a'
    )
    if (!link || link.origin !== location.origin) return

    const prefix = link.pathname.slice(base.length).split('/')[0]
    try {
      localStorage.setItem(key, locales.includes(prefix) ? prefix : 'root')
    } catch {
      // The link still works when the browser blocks storage.
    }
  }

  // Save the choice before a new tab or window reads it on the home page.
  document.addEventListener('click', saveLanguage)
  document.addEventListener('auxclick', (event) => {
    if (event.button === 1) saveLanguage(event)
  })

  // Respect direct links, including English guides and the API reference.
  if (location.pathname !== base) return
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
    location.replace(base + locale + '/' + location.search + location.hash)
  }
})()
