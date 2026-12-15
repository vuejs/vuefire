import { afterEach, expect, it, vi } from 'vitest'
import { consola } from 'consola'
import { autodetectEmulators } from '../src/module/emulators'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it.each([
  [undefined, true, false],
  ['false', true, false],
  ['0', true, false],
  ['true', false, false],
  ['true', true, true],
] as const)(
  'production discovery with flag %s and enabled=%s',
  async (flag, enabled, allowed) => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VUEFIRE_EMULATORS', flag)
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined)
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined)
    const services = { firestore: { host: '127.0.0.1', port: 8080 } }
    const discover = vi.fn(async () => Response.json(services))
    vi.stubGlobal('fetch', discover)
    const result = await autodetectEmulators(
      { config: {}, emulators: { enabled }, auth: { enabled: false } },
      consola
    )
    expect(discover).toHaveBeenCalledTimes(allowed ? 1 : 0)
    expect(result).toEqual(allowed ? services : null)
  }
)

it.each([true, false])(
  'respects auth.enabled=%s when the Auth emulator host is set',
  async (enabled) => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', 'localhost:9190')
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined)
    const firestore = { host: '127.0.0.1', port: 8080 }
    vi.stubGlobal('fetch', async () =>
      Response.json({ auth: { host: '127.0.0.1', port: 9099 }, firestore })
    )

    const result = await autodetectEmulators(
      { config: {}, emulators: { enabled: true }, auth: { enabled } },
      consola
    )

    expect(result).toEqual(
      enabled
        ? { auth: { host: 'localhost', port: 9190 }, firestore }
        : { firestore }
    )
    expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBe(
      enabled ? 'localhost:9190' : undefined
    )
  }
)
