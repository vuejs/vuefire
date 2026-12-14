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
