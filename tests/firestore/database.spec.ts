import { deleteApp, initializeApp } from 'firebase/app'
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore'
import { expect, expectTypeOf, it, onTestFinished, vi } from 'vitest'
import { createApp } from 'vue'
import {
  useFirestore,
  VueFire,
  _VueFireFirestore,
  type UseFirestoreOptions,
} from '../../src'
import { firebaseApp, firestore, tds } from '../utils'

vi.mock('firebase/firestore', async (load) => {
  const sdk = await load<typeof import('firebase/firestore')>()
  return { ...sdk, getFirestore: vi.fn(sdk.getFirestore) }
})

it('selects a database on the injected app or an explicit app', () => {
  const installed = initializeApp(firebaseApp.options, 'installed')
  onTestFinished(() => deleteApp(installed))
  const app = createApp({}).use(VueFire, { firebaseApp: installed })
  app.runWithContext(() => {
    expect(useFirestore()).toBe(getFirestore(installed))
    expect(useFirestore({})).toBe(getFirestore(installed))
    expect(useFirestore({ databaseId: '(default)' })).toBe(useFirestore())
    expect(useFirestore({ databaseId: 'archive' })).toBe(
      getFirestore(installed, 'archive')
    )
    const appName = firebaseApp.name
    expect(useFirestore(appName)).toBe(firestore)
    expect(useFirestore({ appName })).toBe(firestore)
    expect(useFirestore({ appName, databaseId: 'archive' })).toBe(
      getFirestore(firebaseApp, 'archive')
    )
  })
})

it('keeps the configured database and emulator scoped to the installed app', () => {
  const other = initializeApp(firebaseApp.options, 'other')
  onTestFinished(() => deleteApp(other))
  const connect = vi.fn()
  const app = createApp({}).use(VueFire, {
    firebaseApp,
    modules: [_VueFireFirestore('archive', connect)],
  })
  const archive = getFirestore(firebaseApp, 'archive')
  const reports = getFirestore(firebaseApp, 'reports')
  app.runWithContext(() => {
    expect(useFirestore()).toBe(archive)
    expect(useFirestore({})).toBe(archive)
    expect(useFirestore({ databaseId: 'reports' })).toBe(reports)
    expect(useFirestore({ databaseId: '(default)' })).toBe(firestore)
    expect(useFirestore(firebaseApp.name)).toBe(firestore)
    expect(useFirestore(other.name)).toBe(getFirestore(other))
    expect(useFirestore({ appName: other.name, databaseId: 'reports' })).toBe(
      getFirestore(other, 'reports')
    )
    expect(() => useFirestore({ databaseId: '' })).toThrow(/databaseId/)
    expect(connect.mock.calls).toEqual([[archive], [archive], [reports]])
    vi.mocked(getFirestore).mockReturnValueOnce(firestore)
    expect(() => useFirestore()).toThrow(/databaseId/)
  })
  expect(useFirestore()).toBe(firestore)
})

it('rejects an empty database ID instead of using the default database', () => {
  expect(() => useFirestore({ databaseId: '' })).toThrow(/databaseId/)
})

it('rejects an SDK that ignores the requested database ID', () => {
  vi.mocked(getFirestore).mockReturnValueOnce(firestore)
  expect(() => useFirestore({ databaseId: 'archive' })).toThrow(
    /databaseId|named databases/
  )
  expect(useFirestore()).toBe(firestore)
})

it('keeps documents at the same path separate on the emulator', async () => {
  const archive = useFirestore({ databaseId: 'archive' })
  expect(archive).not.toBe(firestore)
  connectFirestoreEmulator(archive, '127.0.0.1', 8080)
  const current = doc(collection(firestore, '__tests'))
  const archived = doc(archive, current.path)
  onTestFinished(() => deleteDoc(current))
  onTestFinished(() => deleteDoc(archived))
  await setDoc(current, { version: 2 })
  await setDoc(archived, { version: 1 })
  expect((await getDocFromServer(current)).data()).toEqual({ version: 2 })
  expect((await getDocFromServer(archived)).data()).toEqual({ version: 1 })
})

tds(() => {
  const options: UseFirestoreOptions = {
    appName: 'shop',
    databaseId: 'archive',
  }
  expectTypeOf(useFirestore(options)).toEqualTypeOf<Firestore>()
  expectTypeOf(useFirestore('shop')).toEqualTypeOf<Firestore>()
  // @ts-expect-error: database IDs are strings
  useFirestore({ databaseId: 42 })
  // @ts-expect-error: a database ID must be passed by name
  useFirestore('shop', 'archive')
})
