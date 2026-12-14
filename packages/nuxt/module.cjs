// Keep the legacy callable export while sharing the Nuxt module's ESM implementation.
module.exports = async function (...args) {
  const { default: vuefire } = await import('./dist/module.mjs')
  return vuefire.apply(this, args)
}

module.exports.meta = require('./dist/module.json')
module.exports.getMeta = async () => module.exports.meta
