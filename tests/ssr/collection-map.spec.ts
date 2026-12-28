import { renderToString } from '@vue/server-renderer'
import { parse, stringify } from 'devalue'
import {
  collection as firestoreCollection,
  doc,
  orderBy,
  query,
} from 'firebase/firestore'
import { createSSRApp, defineComponent, h, shallowRef } from 'vue'
import { expect, it } from 'vitest'
import {
  useCollection,
  useCollectionMap,
  usePendingPromises,
  useSSRInitialState,
  VueFire,
} from '../../src'
import { firebaseApp, firestore, setupFirestoreRefs } from '../utils'

const { collection, setDoc } = setupFirestoreRefs()

it.each([
  ['devalue', (state: unknown) => parse(stringify(state))],
  ['JSON', (state: unknown) => JSON.parse(JSON.stringify(state))],
])(
  'hydrates useCollectionMap() next to useCollection() with %s',
  async (_, roundTrip) => {
    const list = collection<{ text: string }>()
    // digit IDs move to the front of an object
    await setDoc(doc(list, 'b'), { text: 'first' })
    await setDoc(doc(list, '1'), { text: 'second' })
    const sorted = query(list, orderBy('text'))

    let bindings!: ReturnType<typeof bind>
    function bind() {
      return {
        list: useCollection(list),
        map: useCollectionMap(list),
        sortedList: useCollection(sorted, { ssrKey: 'sorted' }),
        sortedMap: useCollectionMap(sorted, { ssrKey: 'sorted' }),
        // no key can be derived from a query
        unkeyed: useCollectionMap(sorted),
      }
    }
    const root = defineComponent({
      setup() {
        bindings = bind()
        return () =>
          h(
            'p',
            Object.entries(bindings.map.value)
              .map(([id, todo]) => `${id}:${todo!.text}`)
              .join()
          )
      },
    })

    const server = createSSRApp(root).use(VueFire, { firebaseApp })
    expect(await renderToString(server)).toBe('<p>1:second,b:first</p>')
    await usePendingPromises(firebaseApp, server)
    const payload = roundTrip(
      useSSRInitialState(undefined, firebaseApp, server)
    ) as ReturnType<typeof useSSRInitialState>

    expect(Object.keys(payload.f).sort()).toEqual(
      [list.path, `${list.path}//map`, 'sorted', 'sorted//map'].sort()
    )

    const client = createSSRApp({ render: () => null }).use(VueFire, {
      firebaseApp,
    })
    useSSRInitialState(payload, firebaseApp, client)
    const hydrated = client.runWithContext(bind)

    for (const map of [hydrated.map, hydrated.sortedMap]) {
      expect(map.pending.value).toBe(false)
      expect(map.value).toEqual({
        1: { text: 'second' },
        b: { text: 'first' },
      })
      expect(Object.getPrototypeOf(map.value)).toBeNull()
      expect(map.value.b).toHaveProperty('id', 'b')
    }
    expect(hydrated.list.value).toEqual([{ text: 'second' }, { text: 'first' }])
    expect(hydrated.sortedList.value).toEqual([
      { text: 'first' },
      { text: 'second' },
    ])
    expect(hydrated.unkeyed.value).toEqual({})
  }
)

it('follows a source that changes after hydration', async () => {
  const first = firestoreCollection(firestore, 'todos')
  const second = collection<{ text: string }>()
  await setDoc(doc(second, 'a'), { text: 'live' })
  const app = createSSRApp({ render: () => null }).use(VueFire, { firebaseApp })
  useSSRInitialState(
    {
      f: { [`${first.path}//map`]: { old: { text: 'server' } } },
      r: {},
      s: {},
      u: {},
    },
    firebaseApp,
    app
  )
  const source = shallowRef<typeof first>(first)
  const data = app.runWithContext(() => useCollectionMap(source))
  expect(data.value).toEqual({ old: { text: 'server' } })

  source.value = second as typeof first
  await Promise.resolve()
  await data.promise.value
  expect(data.value).toEqual({ a: { text: 'live' } })
  data.stop()
})
