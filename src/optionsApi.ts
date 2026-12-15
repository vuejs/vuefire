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

type Vue2ProvideMerge = (
  parent: unknown,
  child: Vue2Instance['_provided'] | undefined,
  vm?: Vue2Instance,
  option?: string
) => unknown

// vue-demi's Vue 2.7 createApp() shares Vue.mixin across all roots. Keep
// request-specific methods and hooks in the root's provides, never on Vue.
function vue2Mixin(app: App, key: symbol) {
  // vue-demi puts app provides in the root's mount options. A global mixin
  // can merge them into a function that Vue calls only after immediate
  // watchers. Capture just our entry without evaluating any user provides.
  const bindings = new WeakMap<Vue2Instance, Vue2Binding>()
  const strategies = app.config.optionMergeStrategies as Record<
    string,
    Vue2ProvideMerge
  >
  const merge = strategies.provide
  strategies.provide = function (...args) {
    const [, child, vm] = args
    const binding = child?.[key]
    if (vm && binding) bindings.set(vm, binding)
    return merge.apply(this, args)
  }

  function prepare(vm: Vue2Instance, binding: Vue2Binding) {
    Object.assign(vm, binding.methods)
    binding.hooks.beforeCreate.call(vm)
  }

  return {
    beforeCreate(this: Vue2Instance) {
      // Children already inherit their parent's provides.
      const binding = this._provided[key] || bindings.get(this)
      if (!binding) return
      bindings.set(this, binding)
      prepare(this, binding)
    },
    created(this: Vue2Instance) {
      const binding = this._provided[key]
      if (!binding) return
      // Another plugin may have replaced the merge strategy. Fall back to
      // Vue's resolved provides without resetting an early watcher's refs.
      if (!bindings.delete(this)) prepare(this, binding)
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
        app.mixin(vue2Mixin(app, key))
      }
    }
  }
}
