import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ConsolaInstance } from 'consola'
import { autodetectEmulators } from '../src/module/emulators'
import type { VueFireNuxtModuleOptionsResolved } from '../src/module/options'

const logger = {
  debug: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
} as unknown as ConsolaInstance

const firestore = { host: '127.0.0.1', port: 8080 }

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined)
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined)
  vi.stubEnv('FIREBASE_STORAGE_EMULATOR_HOST', undefined)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

function detect(emulators: Record<string, unknown> = { enabled: true }) {
  return autodetectEmulators(
    {
      config: {},
      emulators,
      auth: { enabled: false },
    } as unknown as VueFireNuxtModuleOptionsResolved,
    logger
  )
}

function respond(response: Response) {
  const discover = vi.fn(() => Promise.resolve(response))
  vi.stubGlobal('fetch', discover)
  return discover
}

it('asks the emulator hub on the configured host', async () => {
  const discover = respond(Response.json({ firestore }))
  await expect(detect({ enabled: true, host: '10.0.0.2' })).resolves.toEqual({
    firestore,
  })
  expect(discover).toHaveBeenCalledWith('http://10.0.0.2:4400/emulators')
})

it('ignores a hub that does not answer with 200', async () => {
  respond(new Response('down', { status: 503 }))
  await expect(detect()).resolves.toBeNull()
})

it('stays quiet when the emulators are not running', async () => {
  const error = new Error('fetch failed', {
    cause: { code: 'ECONNREFUSED' },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(error))
  )
  await expect(detect()).resolves.toBeNull()
  expect(logger.error).not.toHaveBeenCalled()
})

it('logs other errors from the emulator hub', async () => {
  const error = new Error('fetch failed', { cause: { code: 'ETIMEDOUT' } })
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(error))
  )
  await expect(detect()).resolves.toBeNull()
  expect(logger.error).toHaveBeenCalledWith('Error fetching emulators', error)
})

it('prefers the host from the env variable', async () => {
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', 'localhost:8181')
  vi.stubEnv('FIREBASE_STORAGE_EMULATOR_HOST', 'localhost:9299')
  respond(
    Response.json({ firestore, storage: { host: '127.0.0.1', port: 9199 } })
  )
  await expect(detect()).resolves.toEqual({
    firestore: { host: 'localhost', port: 8181 },
    storage: { host: 'localhost', port: 9299 },
  })
})

it('keeps the hub values when the env variable is not a valid host', async () => {
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', 'not a host')
  respond(Response.json({ firestore }))
  await expect(detect()).resolves.toEqual({ firestore })
  expect(logger.error).toHaveBeenCalledWith(
    expect.stringContaining('"FIRESTORE_EMULATOR_HOST" env variable is set')
  )
})
