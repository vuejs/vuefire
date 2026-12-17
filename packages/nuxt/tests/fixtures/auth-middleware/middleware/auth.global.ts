import { defineNuxtRouteMiddleware, getCurrentUser, useState } from '#imports'

export default defineNuxtRouteMiddleware(async (to) => {
  // The first auth lookup happens on client navigation, after hydration.
  if (to.path === '/') return
  const status = useState('auth-status')
  status.value = (await getCurrentUser()) === null ? 'signed out' : 'signed in'
})
