import { ensureAdminApp } from 'vuefire/server'
import { provideAdminApp } from './provide'
import { defineNuxtPlugin, useRequestEvent, useRuntimeConfig } from '#imports'

export default defineNuxtPlugin(() =>
  provideAdminApp(
    useRequestEvent(),
    ensureAdminApp(useRuntimeConfig().vuefire?.admin?.options)
  )
)
