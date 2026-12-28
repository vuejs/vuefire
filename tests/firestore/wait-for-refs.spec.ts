import {
  collection,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  type CollectionReference,
  type DocumentReference,
} from 'firebase/firestore'
import {
  createApp,
  effectScope,
  isReactive,
  nextTick,
  shallowRef,
  toRaw,
  watch,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  VueFire,
  globalFirestoreOptions,
  useCollection,
  useDocument,
  useSSRInitialState,
  type UseDocumentOptions,
} from '../../src'
import { firebaseApp, firestore } from '../utils'

vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  getDoc: vi.fn(),
  onSnapshot: vi.fn(),
}))

const vue2 = vi.hoisted(() => ({ enabled: false }))
vi.mock('vue-demi', async (original) => {
  const demi = await original<typeof import('vue-demi')>()
  return {
    ...demi,
    get isVue2() {
      return vue2.enabled
    },
    // Vue 2.7 observes objects in place. toRaw() cannot undo observation.
    toRaw: (value: unknown) => (vue2.enabled ? value : demi.toRaw(value)),
  }
})

interface Listener {
  ref: DocumentReference | CollectionReference
  unsubscribed: boolean
  next: (snapshot: unknown) => void
  fail: (error: Error) => void
}
const denied = Object.assign(new Error('Denied'), { code: 'permission-denied' })
const unavailable = Object.assign(new Error('Offline'), { code: 'unavailable' })
const listeners = new Map<string, Listener>()
const snapshot = (data: unknown) => ({
  exists: () => data !== null,
  data: () => data,
})

describe('Firestore documents with waitForRefs', () => {
  let source: DocumentReference
  let a: DocumentReference
  let b: DocumentReference
  let c: DocumentReference
  let list: CollectionReference
  const scopes: ReturnType<typeof effectScope>[] = []

  beforeEach(({ task }) => {
    // A denial outlives the binding, so each test needs its own paths.
    list = collection(firestore, 'wait-' + task.id)
    source = doc(list, 'source')
    a = doc(list, 'a')
    b = doc(list, 'b')
    c = doc(list, 'c')
    listeners.clear()
    vi.mocked(onSnapshot).mockImplementation(((
      ref: DocumentReference | CollectionReference,
      next: Listener['next'],
      fail: Listener['fail']
    ) => {
      const listener = { ref, next, fail, unsubscribed: false }
      listeners.set(ref.path, listener)
      return () => {
        listener.unsubscribed = true
        // a newer listener of the same path must stay
        if (listeners.get(ref.path) === listener) listeners.delete(ref.path)
      }
    }) as unknown as typeof onSnapshot)
  })

  afterEach(() => {
    vue2.enabled = false
    scopes.splice(0).forEach((scope) => scope.stop())
  })

  const emit = (ref: DocumentReference, data: unknown) =>
    listeners.get(ref.path)!.next(snapshot(data))
  const fail = (ref: DocumentReference, error: Error = denied) =>
    listeners.get(ref.path)!.fail(error)
  const failConversion = (ref: DocumentReference) =>
    listeners.get(ref.path)!.next({
      exists: () => true,
      data: () => {
        throw unavailable
      },
    })

  function setup() {
    const app = createApp({}).use(VueFire, { firebaseApp })
    const scope = effectScope()
    scopes.push(scope)
    return {
      scope,
      state: useSSRInitialState(undefined, firebaseApp, app),
      run: <T>(use: () => T): T => app.runWithContext(() => scope.run(use)!),
    }
  }

  // every value the ref takes, including changes deep inside of it
  function record(data: { value: unknown }) {
    const seen: unknown[] = []
    watch(
      () => JSON.stringify(data.value),
      (value) => seen.push(value === undefined ? value : JSON.parse(value)),
      { flush: 'sync' }
    )
    return seen
  }

  function bind(options: UseDocumentOptions = { waitForRefs: true }) {
    const context = setup()
    const data = context.run(() => useDocument(source, options))
    const settled = vi.fn()
    data.promise.value.then(settled, settled)
    return { ...context, data, settled, seen: record(data) }
  }

  it.each([true, false])(
    'settles a read stopped by a nested converter (waitForRefs: %s)',
    async (waitForRefs) => {
      const { data } = bind({ waitForRefs })
      const first = data.promise.value
      emit(source, { a })
      listeners.get(a.path)!.next({
        exists: () => true,
        data: () => {
          data.stop(true)
          return { name: 'stale' }
        },
      })
      await expect(first).resolves.toBeNull()
      expect(data.value).toBeNull()
      expect(listeners.size).toBe(0)
    }
  )

  it('shows the document once every reference has loaded', async () => {
    const { data, seen, settled } = bind()
    emit(source, { name: 's', a, list: [b], nested: { c } })
    emit(a, { name: 'a' })
    emit(c, { name: 'c' })
    await nextTick()
    expect(data.value).toBeUndefined()
    expect(data.pending.value).toBe(true)
    expect(settled).not.toHaveBeenCalled()

    emit(b, { name: 'b' })
    const complete = {
      name: 's',
      a: { name: 'a' },
      list: [{ name: 'b' }],
      nested: { c: { name: 'c' } },
    }
    expect(seen).toEqual([complete])
    await expect(data.promise.value).resolves.toEqual(complete)
    expect(data.pending.value).toBe(false)
  })

  it('leaves data in a shallow target non-reactive', () => {
    const { data } = bind({
      waitForRefs: true,
      target: shallowRef(),
      maxRefDepth: 0,
    })
    emit(source, { a })
    expect(data.value).toEqual({ a: a.path })
    expect(isReactive(data.value)).toBe(false)
  })

  it('keeps nested data in a Vue 2 shallow target non-reactive', () => {
    const target = shallowRef()
    bind({ waitForRefs: true, target })
    vue2.enabled = true
    emit(source, { a })
    emit(a, { name: 'first' })
    expect(isReactive(target.value)).toBe(false)
    expect(isReactive(target.value.a)).toBe(false)
    emit(a, { name: 'second' })
    expect(target.value.a).toEqual({ name: 'second' })
    expect(isReactive(target.value.a)).toBe(false)
  })

  it('waits for references inside of references, down to maxRefDepth', () => {
    const { seen } = bind()
    emit(source, { a })
    emit(a, { b })
    expect(seen).toEqual([])
    emit(b, { c })
    expect(seen).toEqual([{ a: { b: { c: c.path } } }])
    expect(listeners.has(c.path)).toBe(false)
  })

  it.each([{}, { waitForRefs: false }, { wait: true }])(
    'shows paths while loading with the options %o',
    (options) => {
      const { seen } = bind(options)
      emit(source, { a })
      expect(seen).toEqual([{ a: a.path }])
      emit(a, { name: 'a' })
      expect(seen).toEqual([{ a: a.path }, { a: { name: 'a' } }])
    }
  )

  it.each([
    { change: 'database', waitForRefs: false },
    { change: 'database', waitForRefs: true },
    { change: 'converter', waitForRefs: false },
    { change: 'converter', waitForRefs: true },
  ])(
    'replaces a nested listener when only the $change changes (waitForRefs: $waitForRefs)',
    ({ change, waitForRefs }) => {
      const { data } = bind({ waitForRefs })
      const replacement =
        change === 'database'
          ? doc(getFirestore(firebaseApp, 'archive'), a.path)
          : a.withConverter({
              ...globalFirestoreOptions.converter,
              fromFirestore: () => ({ name: 'archive' }),
            })
      emit(source, { archive: false, a })
      emit(a, { name: 'primary' })
      const first = listeners.get(a.path)!
      const primary = { archive: false, a: { name: 'primary' } }

      emit(source, {
        archive: false,
        a: a.withConverter(globalFirestoreOptions.converter),
      })
      expect(listeners.get(a.path)).toBe(first)
      expect(data.value).toEqual(primary)

      emit(source, { archive: true, a: replacement })
      expect(first.unsubscribed).toBe(true)
      const current = listeners.get(a.path)!
      expect(current.ref.firestore).toBe(replacement.firestore)
      expect(current.ref.converter).toBe(
        replacement.converter ?? globalFirestoreOptions.converter
      )
      expect(data.value).toEqual(
        waitForRefs ? primary : { archive: true, a: a.path }
      )

      current.next(snapshot({ name: 'archive' }))
      first.next(snapshot({ name: 'late' }))
      expect(data.value).toEqual({ archive: true, a: { name: 'archive' } })
    }
  )

  it('keeps the previous document until a new reference has loaded', () => {
    const { data } = bind()
    emit(source, { name: 'first', a })
    emit(a, { name: 'a' })

    emit(source, { name: 'second', a, b })
    expect(data.value).toEqual({ name: 'first', a: { name: 'a' } })
    // changes to the referenced documents arrive with the next version
    emit(a, { name: 'a2' })
    expect(data.value).toEqual({ name: 'first', a: { name: 'a' } })
    emit(b, { name: 'b' })
    expect(data.value).toEqual({
      name: 'second',
      a: { name: 'a2' },
      b: { name: 'b' },
    })
    emit(b, { name: 'b2' })
    expect(data.value).toMatchObject({ b: { name: 'b2' } })

    // nothing to load, nothing to wait for
    emit(source, { name: 'third', b })
    expect(data.value).toEqual({ name: 'third', b: { name: 'b2' } })
  })

  it.each([false, true])(
    'never publishes a retired reference while waiting for a sibling (deep: %s)',
    async (deep) => {
      const { data, seen } = bind({ waitForRefs: true, maxRefDepth: 3 })
      const parent = deep ? doc(list, 'parent') : a
      const next = doc(list, 'next')
      emit(source, { a, b })
      if (deep) emit(a, { parent })
      emit(parent, { child: c })
      emit(c, { name: 'old' })
      emit(parent, { child: next })
      expect(listeners.has(c.path)).toBe(false)
      emit(b, null)
      expect(seen).toEqual([])
      emit(next, { name: 'new' })
      const fresh = { child: { name: 'new' } }
      const expected = { a: deep ? { parent: fresh } : fresh, b: null }
      await expect(data.promise.value).resolves.toEqual(expected)
      expect(seen).toEqual([expected])
    }
  )

  it.each([false, true])(
    'waits for a replacement started before the outer update (deep: %s)',
    (deep) => {
      const { data, seen } = bind({ waitForRefs: true, maxRefDepth: 3 })
      const parent = deep ? doc(list, 'parent') : a
      const next = doc(list, 'next')
      emit(source, { a })
      if (deep) emit(a, { parent })
      emit(parent, { child: c })
      emit(c, { name: 'old' })
      emit(parent, { child: next })
      emit(source, { a, b })
      emit(b, null)
      expect(seen).toHaveLength(1)
      emit(next, { name: 'new' })
      const fresh = { child: { name: 'new' } }
      expect(data.value).toEqual({
        a: deep ? { parent: fresh } : fresh,
        b: null,
      })
    }
  )

  it('keeps a shared parent unchanged until the outer sibling loads', () => {
    const { data, seen } = bind({ waitForRefs: true, maxRefDepth: 3 })
    const old = doc(list, 'old')
    const next = doc(list, 'next')
    emit(source, { a })
    emit(a, { c })
    emit(c, { child: old })
    emit(old, { name: 'old' })
    emit(source, { a, b })
    emit(c, { child: next })
    emit(next, { name: 'new' })
    expect(seen).toHaveLength(1)
    emit(b, null)
    expect(data.value).toEqual({
      a: { c: { child: { name: 'new' } } },
      b: null,
    })
  })

  it('holds back nested changes while waiting for a sibling', () => {
    const { data, seen } = bind()
    emit(source, { version: 1, a })
    emit(a, Object.defineProperty({ list: [c] }, 'id', { value: a.id }))
    emit(c, { name: 'old' })

    emit(source, { version: 2, a, b })
    emit(c, { name: 'new' })
    expect(data.value).toEqual({ version: 1, a: { list: [{ name: 'old' }] } })
    emit(source, { version: 3, a, b })
    emit(b, { name: 'b' })
    expect(seen).toEqual([
      { version: 1, a: { list: [{ name: 'old' }] } },
      { version: 3, a: { list: [{ name: 'new' }] }, b: { name: 'b' } },
    ])
    emit(c, { name: 'latest' })
    expect(data.value).toMatchObject({
      a: { id: a.id, list: [{ name: 'latest' }] },
    })
  })

  it('holds back changes below a field with a dot in its name', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { 'x.y': { 'z.': c } })
    emit(c, { name: 'old' })
    emit(source, { a, b })
    emit(c, { name: 'new' })
    expect(data.value).toEqual({ a: { 'x.y': { 'z.': { name: 'old' } } } })
    emit(b, null)
    expect(data.value).toEqual({
      a: { 'x.y': { 'z.': { name: 'new' } } },
      b: null,
    })
  })

  it('isolates Vue 2 reactive accessors while a sibling is loading', () => {
    const data = setup().run(() =>
      useDocument<{ a: { c: unknown } }>(source, { waitForRefs: true })
    )
    emit(source, { a })
    emit(a, Object.defineProperty({ c }, 'id', { value: a.id }))
    emit(c, { name: 'old' })

    // Vue 2.7 observes properties in place, so toRaw() still exposes accessors.
    const shown = toRaw(data.value!.a)
    let value = shown.c
    Object.defineProperty(shown, 'c', {
      get: () => value,
      set: (next) => (value = next),
    })
    Object.defineProperty(shown, '__ob__', { value: {} })

    emit(source, { a, b })
    emit(c, { name: 'new' })
    expect(data.value?.a.c).toEqual({ name: 'old' })
    emit(b, null)
    expect(data.value?.a.c).toEqual({ name: 'new' })
    expect(data.value?.a).not.toHaveProperty('__ob__')
    expect(Object.getOwnPropertyDescriptor(data.value?.a, 'id')).toMatchObject({
      value: a.id,
      enumerable: false,
    })
    emit(c, { name: 'latest' })
    expect(data.value?.a.c).toEqual({ name: 'latest' })
    expect(shown.c).toEqual({ name: 'old' })
  })

  it('hides denied data inside a shared reference while its ancestor waits', () => {
    const { data } = bind({ waitForRefs: true, maxRefDepth: 3 })
    const d = doc(list, 'd')
    emit(source, { a })
    emit(a, { c })
    emit(c, { d })
    emit(d, { name: 'secret' })

    emit(source, { a, b })
    emit(d, { name: 'new' })
    expect(data.value).toEqual({ a: { c: { d: { name: 'secret' } } } })
    fail(d)
    expect(data.value).toBeNull()
    emit(b, null)
    expect(data.value).toEqual({ a: { c: { d: d.path } }, b: null })
  })

  it('keeps the previous references when they change places', () => {
    const { data, seen } = bind()
    emit(source, { list: [a, b] })
    emit(a, { name: 'a' })
    emit(b, { name: 'b' })

    emit(source, { list: [b, a] })
    emit(b, { name: 'b' })
    expect(data.value).toEqual({ list: [{ name: 'a' }, { name: 'b' }] })
    emit(a, { name: 'a' })
    expect(seen).toEqual([
      { list: [{ name: 'a' }, { name: 'b' }] },
      { list: [{ name: 'b' }, { name: 'a' }] },
    ])
  })

  it('keeps a referenced document until its own new reference has loaded', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { name: 'a' })

    emit(a, { name: 'a2', b })
    expect(data.value).toEqual({ a: { name: 'a' } })
    // the parent can change in the meantime
    emit(source, { title: 't', a })
    expect(data.value).toEqual({ title: 't', a: { name: 'a' } })
    emit(b, { name: 'b' })
    expect(data.value).toEqual({
      title: 't',
      a: { name: 'a2', b: { name: 'b' } },
    })
  })

  it('does not mix up fields of a referenced document and of its parent', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { a: 'first' })
    emit(a, { a: 'second' })
    expect(data.value).toEqual({ a: { a: 'second' } })
  })

  it('waits for the new reference if it changes while loading', () => {
    const { seen } = bind()
    emit(source, { ref: a })
    emit(source, { ref: b })
    expect(listeners.has(a.path)).toBe(false)
    expect(seen).toEqual([])
    emit(b, { name: 'b' })
    expect(seen).toEqual([{ ref: { name: 'b' } }])
  })

  it.each([
    [false, { name: 'a' }],
    [true, null],
  ])(
    'switches to another document with reset %s',
    async (reset, whileLoading) => {
      const selected = shallowRef(a)
      const { run } = setup()
      const data = run(() =>
        useDocument(selected, { waitForRefs: true, reset })
      )
      emit(a, { name: 'a' })

      selected.value = source
      await nextTick()
      emit(source, { b })
      expect(data.value).toEqual(whileLoading)
      expect(data.pending.value).toBe(true)
      emit(b, { name: 'b' })
      expect(data.value).toEqual({ b: { name: 'b' } })
    }
  )

  it('keeps the hydrated document until the references have loaded', () => {
    const { run, state } = setup()
    state.f[source.path] = { a: { name: 'server' } }
    const data = run(() => useDocument(source, { waitForRefs: true }))
    const seen = record(data)
    expect(data.pending.value).toBe(false)

    emit(source, { a })
    expect(seen).toEqual([])
    emit(a, { name: 'client' })
    expect(seen).toEqual([{ a: { name: 'client' } }])
  })

  it('drops the hydrated document if one of its references is denied', async () => {
    const { run, state } = setup()
    state.f[source.path] = { a: { name: 'secret' }, b: { name: 'b' } }
    const data = run(() => useDocument(source, { waitForRefs: true }))

    emit(source, { a, b })
    fail(a)
    expect(data.value).toBeNull()
    emit(b, { name: 'b' })
    expect(data.value).toEqual({ a: a.path, b: { name: 'b' } })
    await expect(data.promise.value).rejects.toBe(denied)
    expect(data.error.value).toBe(denied)
    expect(state.f).not.toHaveProperty(source.path)
  })

  it('hides the previous document if a reference on screen is denied while waiting', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { name: 'secret' })

    emit(source, { a, b })
    fail(a)
    expect(data.value).toBeNull()
    emit(b, { name: 'b' })
    expect(data.value).toEqual({ a: a.path, b: { name: 'b' } })
  })

  it('hides a referenced document if a reference below it is denied while it waits', () => {
    const { data } = bind()
    emit(source, { title: 't', a })
    emit(a, { c })
    emit(c, { name: 'secret' })

    emit(a, { c, b })
    expect(data.value).toEqual({ title: 't', a: { c: { name: 'secret' } } })
    fail(c)
    expect(data.value).toEqual({ title: 't', a: null })
    // still hidden in a new version of the parent
    emit(source, { title: 't2', a })
    expect(data.value).toEqual({ title: 't2', a: null })
    emit(b, { name: 'b' })
    expect(data.value).toEqual({
      title: 't2',
      a: { c: c.path, b: { name: 'b' } },
    })
  })

  it('replaces a shown reference with its path when it gets denied', () => {
    const { data } = bind()
    emit(source, { a, b })
    emit(a, { name: 'a' })
    emit(b, { name: 'b' })

    fail(a)
    expect(data.value).toEqual({ a: a.path, b: { name: 'b' } })
    emit(source, { title: 't', a, b })
    expect(data.value).toEqual({ title: 't', a: a.path, b: { name: 'b' } })
  })

  it.each([
    ['is denied', () => fail(a)],
    ['fails to load', () => fail(a, unavailable)],
    ['cannot be converted', () => failConversion(a)],
  ])('still shows the document if a reference %s', async (_, act) => {
    const { data, seen } = bind()
    emit(source, { ref: a })
    expect(seen).toEqual([])
    act()
    expect(data.value).toEqual({ ref: a.path })
    await expect(data.promise.value).rejects.toBeDefined()
    expect(data.error.value).toBeDefined()
    expect(data.pending.value).toBe(false)
  })

  it.each([
    ['a listener error', () => fail(a, unavailable)],
    ['a conversion error', () => failConversion(a)],
  ])('discards a waiting subtree after %s', async (reason, act) => {
    const { data, seen } = bind()
    emit(source, { a })
    emit(a, { c })
    const late = listeners.get(c.path)!
    act()
    await expect(data.promise.value).rejects.toBe(unavailable)
    late.next(snapshot({ name: 'stale' }))
    expect(seen).toEqual([{ a: a.path }])
    expect(listeners.has(c.path)).toBe(false)

    if (reason === 'a conversion error') {
      emit(a, { b })
      expect(data.value).toEqual({ a: a.path })
      emit(b, { name: 'fresh' })
      expect(data.value).toEqual({ a: { b: { name: 'fresh' } } })
    }
  })

  it.each([
    ['a listener error', () => fail(a, unavailable)],
    ['a conversion error', () => failConversion(a)],
  ])('withdraws a shown subtree discarded after %s', (_, act) => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { c })
    emit(c, { name: 'secret' })
    emit(a, { c, b })
    const late = listeners.get(b.path)!
    expect(data.value).toEqual({ a: { c: { name: 'secret' } } })

    act()
    expect(data.value).toEqual({ a: a.path })
    expect(data.error.value).toBe(unavailable)
    expect(listeners.has(c.path)).toBe(false)
    expect(listeners.has(b.path)).toBe(false)
    late.next(snapshot({ name: 'late' }))
    emit(source, { title: 'next', a })
    expect(data.value).toEqual({ title: 'next', a: a.path })
  })

  it.each([
    ['a listener error', () => fail(a, unavailable)],
    ['a conversion error', () => failConversion(a)],
  ])('hides a hydrated subtree discarded after %s', async (_, act) => {
    const { run, state } = setup()
    state.f[source.path] = { a: { c: { name: 'hydrated' } } }
    const data = run(() => useDocument(source, { waitForRefs: true }))
    emit(source, { a, b })
    emit(a, { c })
    expect(data.value).toEqual({ a: { c: { name: 'hydrated' } } })

    act()
    expect(data.value).toBeNull()
    expect(listeners.has(c.path)).toBe(false)
    await expect(data.promise.value).rejects.toBe(unavailable)
    emit(b, null)
    expect(data.value).toEqual({ a: a.path, b: null })
  })

  it('keeps an unrelated previous document when a new subtree fails', () => {
    const { data, seen } = bind()
    emit(source, { title: 'previous' })
    emit(source, { a, b })
    emit(a, { c })
    fail(a, unavailable)
    expect(data.value).toEqual({ title: 'previous' })
    emit(b, null)
    expect(seen).toEqual([{ title: 'previous' }, { a: a.path, b: null }])
  })

  it.each([true, false])(
    'checks the discarded path through staged parents (previously present: %s)',
    async (present) => {
      const { run, state } = setup()
      const previous = { a: present ? { items: [{ name: 'old' }] } : {} }
      state.f[source.path] = previous
      const data = run(() =>
        useDocument(source, { waitForRefs: true, maxRefDepth: 3 })
      )
      emit(source, { a, b })
      emit(a, { items: [c] })
      emit(c, { d: doc(list, 'd') })
      failConversion(c)
      expect(data.value).toEqual(present ? null : previous)
      await expect(data.promise.value).rejects.toBe(unavailable)
      emit(b, null)
      expect(data.value).toEqual({ a: { items: [c.path] }, b: null })
    }
  )

  it('hides a waiting parent when a shown subtree is discarded', () => {
    const { data } = bind()
    const d = doc(list, 'd')
    emit(source, { a })
    emit(a, { c })
    emit(c, { name: 'secret' })
    emit(source, { a, d })
    emit(a, { c, b })
    fail(a, unavailable)
    expect(data.value).toBeNull()
    emit(d, null)
    expect(data.value).toEqual({ a: a.path, d: null })
  })

  const custom = () => ({ stopped: true })
  describe.each([
    ['a custom reset', custom, { stopped: true }],
    ['reset', true, null],
  ])('stopped with %s by a watcher of the error', (_, reset, expected) => {
    it.each([false, true])(
      'keeps the reset when a waiting parent discards a subtree (Vue 2: %s)',
      (isVue2) => {
        vue2.enabled = isVue2
        const { data, seen } = bind()
        emit(source, { a })
        emit(a, { name: 'a' })
        emit(source, { a, b })
        emit(a, { c })
        watch(data.error, () => data.stop(reset), { flush: 'sync' })
        failConversion(a)
        expect(data.value).toEqual(expected)
        expect(seen).toEqual([{ a: { name: 'a' } }, expected])
        expect(listeners.size).toBe(0)
      }
    )

    it('keeps the reset when nested parents wait', () => {
      const { data } = bind({ waitForRefs: true, maxRefDepth: 3 })
      const d = doc(list, 'd')
      emit(source, { a })
      emit(a, { c })
      emit(c, { name: 'c' })
      emit(source, { a, b })
      emit(a, { c, b: doc(list, 'e') })
      emit(c, { d })
      watch(data.error, () => data.stop(reset), { flush: 'sync' })
      fail(c, unavailable)
      expect(data.value).toEqual(expected)
    })

    it('keeps the reset when only the discarded subtree waits', () => {
      const { data } = bind()
      emit(source, { a })
      emit(a, { name: 'a' })
      emit(a, { c })
      watch(data.error, () => data.stop(reset), { flush: 'sync' })
      fail(a, unavailable)
      expect(data.value).toEqual(expected)
    })
  })

  it('hides discarded data if a watcher of the error stops without a reset', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { name: 'a' })
    emit(source, { a, b })
    emit(a, { c })
    watch(data.error, () => data.stop(), { flush: 'sync' })
    failConversion(a)
    expect(data.value).toBeNull()
  })

  it('hides a discarded subtree if a watcher of the error stops without a reset', () => {
    const { data } = bind({ waitForRefs: true, maxRefDepth: 3 })
    emit(source, { title: 't', a })
    emit(a, { c })
    emit(c, { name: 'c' })
    emit(a, { c, b })
    emit(c, { d: doc(list, 'd') })
    watch(data.error, () => data.stop(), { flush: 'sync' })
    fail(c, unavailable)
    expect(data.value).toEqual({ title: 't', a: null })
  })

  it('clears a custom reset if a reference on screen is denied while waiting', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { name: 'secret' })
    emit(source, { a, b })
    watch(data.error, () => data.stop(custom), { flush: 'sync' })
    fail(a)
    expect(data.value).toBeNull()
  })

  describe('a custom reset that copies the document after a denial', () => {
    const secret = { name: 'secret' }
    function stopWith(
      data: ReturnType<typeof bind>['data'],
      reset: () => unknown
    ) {
      watch(data.error, () => data.stop(reset), { flush: 'sync' })
    }

    it.each([false, true])(
      'hides a nested document that waits (Vue 2: %s)',
      (isVue2) => {
        vue2.enabled = isVue2
        const { data } = bind({ waitForRefs: true, maxRefDepth: 3 })
        emit(source, { a })
        emit(a, { c })
        emit(c, secret)
        emit(a, { c, b })
        stopWith(data, () => ({ ...data.value, stopped: true }))
        fail(c)
        expect(data.value).toEqual({ a: null, stopped: true })
      }
    )

    it('hides the outermost of two waiting levels', () => {
      const { data } = bind({ waitForRefs: true, maxRefDepth: 3 })
      const d = doc(list, 'd')
      emit(source, { title: 't', a })
      emit(a, { list: [c] })
      emit(c, { d })
      emit(d, secret)
      emit(a, { moved: c, b })
      emit(c, { d })
      emit(d, secret)
      emit(c, { d, e: doc(list, 'e') })
      stopWith(data, () => ({ ...data.value, stopped: true }))
      fail(d)
      expect(data.value).toEqual({ title: 't', a: null, stopped: true })
    })

    it('hides a reference while nothing waits', () => {
      const { data } = bind()
      emit(source, { a })
      emit(a, { list: [c, 'kept'] })
      emit(c, secret)
      stopWith(data, () => JSON.parse(JSON.stringify(data.value)))
      fail(c)
      expect(data.value).toEqual({ a: { list: [null, 'kept'] } })
    })

    it('hides only the reference if the watcher stops without a reset', () => {
      const { data } = bind()
      emit(source, { title: 't', a })
      emit(a, secret)
      watch(data.error, () => data.stop(), { flush: 'sync' })
      fail(a)
      expect(data.value).toEqual({ title: 't', a: a.path })
    })

    it.each([{ stopped: true }, { a: 'none' }, 'stopped', null])(
      'keeps the reset %o without the denied path',
      (value) => {
        const { data } = bind({ waitForRefs: true, maxRefDepth: 3 })
        emit(source, { a })
        emit(a, { c })
        emit(c, secret)
        emit(a, { c, b })
        stopWith(data, () => value)
        fail(c)
        expect(data.value).toEqual(value)
      }
    )
  })

  it('keeps listening below a shown reference if no update was pending', () => {
    const { data } = bind()
    emit(source, { a })
    emit(a, { c })
    emit(c, { name: 'secret' })
    fail(a, unavailable)
    expect(data.value).toEqual({ a: { c: { name: 'secret' } } })
    fail(c)
    expect(data.value).toEqual({ a: { c: c.path } })
  })

  it('still shows the document if a deeper reference fails to load', () => {
    const { seen } = bind()
    emit(source, { a })
    emit(a, { b })
    fail(b, unavailable)
    expect(seen).toEqual([{ a: { b: b.path } }])
  })

  it('shows null for a missing reference', () => {
    const { seen } = bind()
    emit(source, { a })
    emit(a, null)
    expect(seen).toEqual([{ a: null }])
  })

  it('resolves with null if the document is deleted while waiting', async () => {
    const { data } = bind()
    emit(source, { a })
    emit(source, null)
    expect(data.value).toBeNull()
    expect(listeners.has(a.path)).toBe(false)
    await expect(data.promise.value).resolves.toBeNull()
  })

  it('rejects if access to the document is lost while waiting', async () => {
    const { data } = bind()
    emit(source, { a })
    fail(source)
    expect(data.value).toBeNull()
    expect(listeners.has(a.path)).toBe(false)
    await expect(data.promise.value).rejects.toBe(denied)
  })

  it.each([
    [false, { name: 'first' }],
    [true, null],
  ])('stops while waiting with reset %s', (reset, expected) => {
    const { data, scope } = bind({ waitForRefs: true, reset })
    emit(source, { name: 'first' })
    emit(source, { name: 'second', a })
    scope.stop()
    expect(data.value).toEqual(expected)
    expect(data.pending.value).toBe(false)
    expect(listeners.size).toBe(0)
  })

  it('waits for the references of a one-time read', async () => {
    let finish!: () => void
    const loaded = new Promise<void>((resolve) => {
      finish = resolve
    })
    vi.mocked(getDoc).mockImplementation((async (ref: DocumentReference) => {
      if (ref.path !== source.path) await loaded
      return snapshot(ref.path === source.path ? { a } : { name: 'a' })
    }) as unknown as typeof getDoc)
    const { data, seen } = bind({ waitForRefs: true, once: true })
    await nextTick()
    expect(seen).toEqual([])
    finish()
    await data.promise.value
    expect(seen).toEqual([{ a: { name: 'a' } }])
  })

  it('can be enabled globally', () => {
    globalFirestoreOptions.waitForRefs = true
    try {
      const { seen } = bind({})
      emit(source, { a })
      expect(seen).toEqual([])
      emit(a, { name: 'a' })
      expect(seen).toEqual([{ a: { name: 'a' } }])
    } finally {
      delete globalFirestoreOptions.waitForRefs
    }
  })

  it('does not change collections', () => {
    const { run } = setup()
    const data = run(() =>
      useCollection(list, { waitForRefs: true, wait: false })
    )
    listeners.get(list.path)!.next({
      docChanges: () => [{ type: 'added', newIndex: 0, doc: snapshot({ a }) }],
    })
    expect(data.value).toEqual([{ a: a.path }])
    emit(a, { b })
    expect(data.value).toEqual([{ a: { b: b.path } }])
  })
})
