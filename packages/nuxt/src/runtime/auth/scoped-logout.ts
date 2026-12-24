import { defineEventHandler, getHeader } from 'h3'
import handleSession from './api.session-verification'

// The rendered page is inside the cookie path. Intercept only the module's
// conditional logout there, before any page middleware can redirect guests.
export default defineEventHandler((event) => {
  if (
    event.method === 'POST' &&
    event.path.endsWith('/_vuefire/clear-session') &&
    getHeader(event, 'x-vuefire-clear-session') === '1'
  ) {
    return handleSession(event)
  }
})
