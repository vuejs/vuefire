import {
  onIdTokenChanged,
  beforeAuthStateChanged,
  type User,
  type Auth,
} from 'firebase/auth'
import { defineNuxtPlugin } from '#imports'

/**
 * Sets up a watcher that mints a cookie based auth session. On the server, it reads the cookie to
 * generate the proper auth state. **Must be added after the firebase auth plugin.**
 */
export default defineNuxtPlugin((nuxtApp) => {
  const auth = nuxtApp.$firebaseAuth as Auth

  // send a post request to the server when auth state changes to mint a cookie
  beforeAuthStateChanged(
    auth,
    // if this fails, we rollback the auth state
    mintCookie,
    () => {
      // rollback the auth state
      mintCookie(auth.currentUser)
    }
  )

  // we need both callback to avoid some race conditions
  onIdTokenChanged(auth, mintCookie)
})

let latestUid: string | undefined
let latestSession = 0
let lastRequest: Promise<unknown> = Promise.resolve()

// A request that never settles must not keep the next one, such as a logout, waiting. Leaves room for a cold start.
const REQUEST_TIMEOUT = 30_000

// TODO: should this be throttled to avoid multiple calls
/**
 * Sends a post request to the server to mint a cookie based auth session. The name of the cookie is defined in the
 * api.session.ts file.
 *
 * @param user - the user to mint a cookie for
 */
async function mintCookie(user: User | null) {
  // Refreshing the token below notifies onIdTokenChanged, so only a user change can outdate a mint.
  if (user?.uid !== latestUid) {
    latestUid = user?.uid
    latestSession++
  }
  const session = latestSession
  const jwtToken = await user?.getIdToken(/* forceRefresh */ true)
  // The last response sets the cookie, so a mint still in flight would restore the session after logging out.
  const request = lastRequest.then(() => {
    // A new session can have the same UID, even after an intervening logout.
    if (session !== latestSession) return
    return $fetch(
      // '/api/__session-server',
      '/api/__session',
      {
        method: 'POST',
        timeout: REQUEST_TIMEOUT,
        headers: {
          'x-requested-with': 'XMLHttpRequest',
        },
        // if the token is undefined, the server will delete the cookie
        body: { token: jwtToken },
      }
    )
  })
  lastRequest = request.catch(() => {})
  // throws if the server returns an error so that beforeAuthStateChanged can catch it to cancel
  await request
}
