import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import type { NuxtApp } from '#app'
import firestorePlugin from '../src/runtime/emulators/firestore.plugin'
import { logger } from '../src/runtime/logging'

const emulator = vi.hoisted(() => vi.fn())
vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRuntimeConfig: () => ({
    public: {
      vuefire: {
        emulators: { firestore: emulator() },
      },
    },
  }),
}))
vi.mock('firebase/firestore', async (load) => ({
  ...(await load<typeof import('firebase/firestore')>()),
  connectFirestoreEmulator: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(connectFirestoreEmulator).mockClear()
  emulator.mockReturnValue({ host: '127.0.0.1', port: 8080 })
})

it.each([{ port: 8080 }, { host: '127.0.0.1' }])(
  'does not register an incomplete emulator address %j',
  async (address) => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    onTestFinished(() => {
      warn.mockRestore()
    })
    emulator.mockReturnValueOnce(address)
    const nuxtApp = {} as NuxtApp
    await firestorePlugin(nuxtApp)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('missing host or port')
    )
    expect(connectFirestoreEmulator).not.toHaveBeenCalled()
    expect(nuxtApp).not.toHaveProperty('_vuefireConnectFirestore')
  }
)

it('connects each database once across requests sharing a Firebase app', async () => {
  const firebaseApp = initializeApp(
    { projectId: 'demo-vuefire' },
    'firestore-emulator'
  )
  onTestFinished(() => deleteApp(firebaseApp))
  const current = getFirestore(firebaseApp)
  const archive = getFirestore(firebaseApp, 'archive')
  const reports = getFirestore(firebaseApp, 'reports')
  const manual = getFirestore(firebaseApp, 'manual')
  const sdk =
    await vi.importActual<typeof import('firebase/firestore')>(
      'firebase/firestore'
    )
  sdk.connectFirestoreEmulator(manual, '127.0.0.1', 8080)

  async function request() {
    const nuxtApp = { $firebaseApp: firebaseApp } as NuxtApp & {
      _vuefireConnectFirestore(db: Firestore): void
    }
    await firestorePlugin(nuxtApp)
    return nuxtApp
  }

  const first = await request()
  expect(connectFirestoreEmulator).toHaveBeenCalledTimes(1)
  first._vuefireConnectFirestore(current)
  first._vuefireConnectFirestore(archive)
  first._vuefireConnectFirestore(archive)
  first._vuefireConnectFirestore(manual)

  const second = await request()
  second._vuefireConnectFirestore(archive)
  second._vuefireConnectFirestore(reports)

  expect(vi.mocked(connectFirestoreEmulator).mock.calls).toEqual([
    [current, '127.0.0.1', 8080],
    [archive, '127.0.0.1', 8080],
    [reports, '127.0.0.1', 8080],
  ])
})
