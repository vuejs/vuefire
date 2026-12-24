import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { setImmediate } from 'node:timers/promises'
import { getApp, getApps } from 'firebase/app'
import { createHooks } from 'hookable'
import { createSSRApp } from 'vue'
import { appCache } from 'nuxt-vuefire/runtime/app/lru-cache.js'
import { DECODED_ID_TOKEN_SYMBOL } from 'nuxt-vuefire/runtime/constants.js'

const imports = `
  export const defineNuxtPlugin = plugin => plugin
  export const useRuntimeConfig = () => ({
    public: { vuefire: { config: { projectId: 'demo-one', apiKey: 'demo-key' } } }
  })
`
registerHooks({
  resolve(id, context, next) {
    if (id !== '#imports') return next(id, context)
    return {
      shortCircuit: true,
      url: 'data:text/javascript,' + encodeURIComponent(imports),
    }
  },
})
const { default: installApp } = await import(
  'nuxt-vuefire/runtime/app/plugin.server.js'
)
const { default: installAuth } = await import(
  'nuxt-vuefire/runtime/auth/plugin.server.js'
)

function startRender(uid) {
  const hooks = createHooks()
  const nuxtApp = {
    vueApp: createSSRApp({}),
    runWithContext: (fn) => fn(),
    hook: hooks.hook,
    hooks,
    payload: {},
    [DECODED_ID_TOKEN_SYMBOL]: { uid },
  }
  nuxtApp.$firebaseApp = installApp(nuxtApp).provide.firebaseApp
  installAuth(nuxtApp)
  return nuxtApp
}

const active = startRender('active')
const abandoned = new WeakRef(startRender('abandoned'))
appCache.clear()
assert.equal(getApps().length, 2)

// WeakRef keeps its target alive until the end of the current job.
await setImmediate()
global.gc()
assert.equal(
  abandoned.deref(),
  undefined,
  'The abandoned Nuxt app is still reachable'
)

// Finalizers can run later. Only the active render must still own its app.
const { name } = active.$firebaseApp
assert.equal(getApp(name), active.$firebaseApp)
await active.hooks.callHook('app:rendered')
assert.throws(() => getApp(name), /app\/no-app/)
