import { createApp } from 'vue'
import { expect, it, onTestFinished, vi } from 'vitest'
import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  inMemoryPersistence,
  signInWithCustomToken,
} from 'firebase/auth'
import {
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import {
  VueFire,
  VueFireAuthWithDependencies,
  useCurrentUser,
  useFirebaseAuth,
} from '../../src'
import { decodeSessionCookie } from '../../src/server/auth'

it('keeps a session in its tenant when the same UID exists elsewhere', async () => {
  const host = '127.0.0.1:9099'
  const projectId = 'demo-vuefire'
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', host)
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })
  const adminApp = initializeAdminApp({ projectId }, 'tenant-session')
  onTestFinished(() => deleteAdminApp(adminApp))
  const root = getAuth(adminApp)
  const tenant = root.tenantManager().authForTenant('tenant-a')
  const other = root.tenantManager().authForTenant('tenant-b')
  const uid = crypto.randomUUID()
  for (const scope of [root, tenant, other]) {
    await scope.createUser({ uid })
    onTestFinished(() => scope.deleteUser(uid))
  }

  const firebaseApp = initializeApp(
    { apiKey: 'demo-key', projectId },
    'tenant-session'
  )
  onTestFinished(() => deleteApp(firebaseApp))
  const app = createApp({ render: () => null }).use(VueFire, {
    firebaseApp,
    modules: [
      VueFireAuthWithDependencies({
        tenantId: tenant.tenantId,
        dependencies: { persistence: inMemoryPersistence },
      }),
    ],
  })
  const auth = app.runWithContext(() => useFirebaseAuth())!
  connectAuthEmulator(auth, `http://${host}`, { disableWarnings: true })
  app.mount(document.createElement('div'))
  onTestFinished(() => app.unmount())

  const { user } = await signInWithCustomToken(
    auth,
    await tenant.createCustomToken(uid)
  )
  const current = useCurrentUser(firebaseApp.name)
  await expect.poll(() => current.value?.uid).toBe(uid)
  expect(current.value?.tenantId).toBe(tenant.tenantId)
  const cookie = await tenant.createSessionCookie(await user.getIdToken(), {
    expiresIn: 60 * 60 * 1000,
  })
  await expect(
    decodeSessionCookie(cookie, adminApp, true, tenant.tenantId)
  ).resolves.toMatchObject({ uid, firebase: { tenant: tenant.tenantId } })
  await expect(
    decodeSessionCookie(cookie, adminApp, true, other.tenantId)
  ).resolves.toBeNull()
  await expect(decodeSessionCookie(cookie, adminApp)).resolves.toBeNull()

  // A project-level lookup would still see an enabled account for this UID.
  await tenant.updateUser(uid, { disabled: true })
  await expect(
    decodeSessionCookie(cookie, adminApp, true, tenant.tenantId)
  ).resolves.toBeNull()
})
