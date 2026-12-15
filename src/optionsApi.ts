import { type App, type ComponentPublicInstance, isVue3 } from 'vue-demi'

interface BindingHooks {
  beforeCreate(this: ComponentPublicInstance): void
  created(this: ComponentPublicInstance): void
  beforeUnmount(this: ComponentPublicInstance): void
}

interface Vue2Binding {
  methods: Record<string, unknown>
  hooks: BindingHooks
}

type Vue2Instance = ComponentPublicInstance & {
  _provided: Record<symbol, Vue2Binding | undefined>
}

// vue-demi's Vue 2.7 createApp() shares Vue.mixin across all roots. Keep
// request-specific methods and hooks in the root's provides, never on Vue.
function vue2Mixin(key: symbol) {
  return {
    created(this: Vue2Instance) {
      // Vue 2 initializes provides just before created. Unlike inject(), this
      // also sees bindings installed on the root component itself.
      const binding = this._provided[key]
      if (!binding) return
      Object.assign(this, binding.methods)
      binding.hooks.beforeCreate.call(this)
      binding.hooks.created.call(this)
    },
    beforeDestroy(this: Vue2Instance) {
      this._provided[key]?.hooks.beforeUnmount.call(this)
    },
  }
}

export function createOptionsInstaller() {
  const key = Symbol()
  let installed = false
  return (app: App, methods: Vue2Binding['methods'], hooks: BindingHooks) => {
    if (isVue3) {
      app.mixin(hooks)
    } else if ('prototype' in app) {
      // Legacy standalone plugins installed via Vue.use().
      const { beforeUnmount: beforeDestroy, ...rest } = hooks
      app.mixin({ ...rest, beforeDestroy })
    } else {
      app.provide(key, { methods, hooks })
      if (!installed) {
        installed = true
        app.mixin(vue2Mixin(key))
      }
    }
  }
}
