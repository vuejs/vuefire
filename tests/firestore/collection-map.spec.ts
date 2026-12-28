import { mount } from '@vue/test-utils'
import {
  collection as originalCollection,
  doc,
  DocumentData,
  orderBy,
  where,
} from 'firebase/firestore'
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  computed,
  defineComponent,
  h,
  isReactive,
  nextTick,
  ref,
  shallowRef,
  watch,
  type Ref,
} from 'vue'
import {
  firestoreDefaultConverter,
  useCollectionMap,
  VueFirestoreQueryMap,
} from '../../src'
import { expectType, firestore, setupFirestoreRefs, sleep, tds } from '../utils'

describe(
  'Firestore collections as maps',
  { retry: process.env.CI ? 3 : 1 },
  () => {
    const {
      collection,
      doc: newDoc,
      query,
      addDoc,
      setDoc,
      updateDoc,
      deleteDoc,
    } = setupFirestoreRefs()

    type Todo = { text: string; done?: boolean }

    async function createTodos() {
      const list = collection<Todo>()
      await setDoc(doc(list, 'a'), { text: 'first', done: false })
      await setDoc(doc(list, 'b'), { text: 'second', done: true })
      return list
    }

    it('keys the documents by their ID', async () => {
      const list = await createTodos()
      const { data, promise, pending } = useCollectionMap(list)

      expect(pending.value).toBe(true)
      const resolved = await promise.value

      expect(pending.value).toBe(false)
      expect(resolved).toBe(data.value)
      expect(isReactive(data.value)).toBe(true)
      expect(data.value).toEqual({
        a: { text: 'first', done: false },
        b: { text: 'second', done: true },
      })
      expect(data.value.a).toHaveProperty('id', 'a')
      expect(data.value.missing).toBeUndefined()
    })

    it('does not resolve IDs to inherited members', async () => {
      const list = collection<Todo>()
      const { data, promise } = useCollectionMap(list)
      await promise.value

      expect(Object.getPrototypeOf(data.value)).toBeNull()
      expect(data.value.constructor).toBeUndefined()
      expect(data.value.toString).toBeUndefined()

      await setDoc(doc(list, 'constructor'), { text: 'a' })
      await setDoc(doc(list, 'toString'), { text: 'b' })

      expect(data.value.constructor).toEqual({ text: 'a' })
      expect(data.value.toString).toEqual({ text: 'b' })
    })

    it('follows added, changed and removed documents', async () => {
      const list = await createTodos()
      const { data, promise } = useCollectionMap(list)
      await promise.value
      const texts = computed(() => data.value.a?.text)
      expect(texts.value).toBe('first')

      await updateDoc(doc(list, 'a'), { text: 'changed' })
      expect(texts.value).toBe('changed')

      await setDoc(doc(list, 'c.d'), { text: 'dots' })
      expect(data.value['c.d']).toEqual({ text: 'dots' })

      await deleteDoc(doc(list, 'a'))
      expect(texts.value).toBeUndefined()
      expect(Object.keys(data.value)).toEqual(['b', 'c.d'])
    })

    it('follows the order of the query', async () => {
      const list = await createTodos()
      const { data, promise } = useCollectionMap(query(list, orderBy('text')), {
        ssrKey: 'ordered',
      })
      await promise.value
      expect(Object.keys(data.value)).toEqual(['a', 'b'])

      await setDoc(doc(list, 'c'), { text: 'a new one' })
      expect(Object.keys(data.value)).toEqual(['c', 'a', 'b'])

      await updateDoc(doc(list, 'c'), { text: 'zzz' })
      expect(Object.keys(data.value)).toEqual(['a', 'b', 'c'])
    })

    it('uses the document ID even if the converter drops it', async () => {
      const list = (await createTodos()).withConverter<string, DocumentData>({
        toFirestore: (text) => ({ text }),
        fromFirestore: (snapshot) => snapshot.data().text,
      })
      const { data, promise } = useCollectionMap(list)
      await promise.value

      expect(data.value).toEqual({ a: 'first', b: 'second' })
    })

    it('renders with v-for', async () => {
      const list = await createTodos()
      let promise!: Ref<Promise<unknown>>
      const wrapper = mount(
        defineComponent({
          setup() {
            const todos = useCollectionMap(list)
            promise = todos.promise
            return () =>
              h(
                'ul',
                Object.entries(todos.value).map(([id, todo]) =>
                  h('li', `${id}: ${todo!.text}`)
                )
              )
          },
        })
      )
      await promise.value
      await nextTick()
      expect(wrapper.text()).toBe('a: firstb: second')

      await updateDoc(doc(list, 'b'), { text: 'changed' })
      expect(wrapper.text()).toBe('a: firstb: changed')
    })

    it('fetches once', async () => {
      const list = await createTodos()
      const { data, promise } = useCollectionMap(list, { once: true })
      await promise.value
      await setDoc(doc(list, 'c'), { text: 'third' })
      expect(Object.keys(data.value)).toEqual(['a', 'b'])
    })

    it('resolves to an empty map if a one time read is stopped', async () => {
      const list = await createTodos()
      const { promise, stop } = useCollectionMap(list, { once: true })
      const resolved = promise.value
      stop()
      await expect(resolved).resolves.toEqual({})
    })

    it('is empty without a source and switches sources', async () => {
      const list = await createTodos()
      const source = shallowRef<typeof list | null>(null)
      const { data, promise } = useCollectionMap(source, { reset: true })

      await expect(promise.value).resolves.toBeNull()
      expect(data.value).toEqual({})
      expect(Object.getPrototypeOf(data.value)).toBeNull()

      source.value = list
      await nextTick()
      await promise.value
      expect(Object.keys(data.value)).toEqual(['a', 'b'])

      source.value = null
      await nextTick()
      expect(data.value).toEqual({})
    })

    it('keeps the map on stop unless reset', async () => {
      const list = await createTodos()
      const kept = useCollectionMap(list)
      const reset = useCollectionMap(list)
      const custom = useCollectionMap(list)
      await Promise.all(
        [kept, reset, custom].map(({ promise }) => promise.value)
      )

      kept.stop()
      reset.stop(true)
      custom.stop(() => 'reset')

      expect(Object.keys(kept.value)).toEqual(['a', 'b'])
      expect(reset.value).toEqual({})
      expect(Object.getPrototypeOf(reset.value)).toBeNull()
      expect(custom.value).toBe('reset')
    })

    it('writes to the provided target once everything is loaded', async () => {
      const list = await createTodos()
      const target = ref<VueFirestoreQueryMap<Todo>>({})
      const seen: string[][] = []
      watch(target, (map) => seen.push(Object.keys(map)), { flush: 'sync' })

      const { data, promise } = useCollectionMap(list, { target })
      expect(data).toBe(target)
      await promise.value

      expect(seen).toEqual([['a', 'b']])
    })

    describe.each([true, false])('nested refs (wait: %s)', (wait) => {
      it('binds them and follows their changes', async () => {
        const author = newDoc<{ name: string }>()
        const other = newDoc<{ name: string }>()
        await setDoc(author, { name: 'Ada' })
        await setDoc(other, { name: 'Grace' })
        const list = collection()
        // dots in an ID must not be read as a path
        await setDoc(doc(list, 'first.post'), { author })

        const { data, promise } = useCollectionMap(list, { wait })
        await promise.value
        const name = computed(() => data.value['first.post']?.author?.name)
        expect(name.value).toBe('Ada')

        await updateDoc(author, { name: 'Ada Lovelace' })
        expect(name.value).toBe('Ada Lovelace')

        await updateDoc(doc(list, 'first.post'), { author: other })
        await sleep(20)
        expect(name.value).toBe('Grace')

        // a row inserted before must not move the nested binding
        await setDoc(doc(list, 'a'), { author })
        await updateDoc(other, { name: 'Grace Hopper' })
        expect(name.value).toBe('Grace Hopper')
        expect(data.value.a!.author.name).toBe('Ada Lovelace')
      })
    })

    tds(() => {
      interface TodoI {
        text: string
      }
      const db = firestore
      const todos = originalCollection(db, 'todos')

      expectType<Ref<Partial<Record<string, DocumentData>>>>(
        useCollectionMap(todos)
      )
      // @ts-expect-error: the document might not exist
      void useCollectionMap(todos).value.someId.text
      void useCollectionMap(todos).value.someId?.text

      expectTypeOf(
        useCollectionMap(todos.withConverter(firestoreDefaultConverter)).value
          .someId!.id
      ).toEqualTypeOf<string>()
      expectTypeOf(
        useCollectionMap<TodoI>(todos).value.someId!.id
      ).toEqualTypeOf<string>()
      expectTypeOf(
        useCollectionMap<TodoI>(todos).data.value.someId!.text
      ).toEqualTypeOf<string>()

      const typed = todos.withConverter<TodoI, DocumentData>({
        fromFirestore: (snapshot) => ({ text: snapshot.data().text }),
        toFirestore: (todo) => todo,
      })
      expectTypeOf(useCollectionMap(typed).value.someId).toEqualTypeOf<
        TodoI | undefined
      >()
      // @ts-expect-error: no id with a custom converter
      void useCollectionMap(typed).value.someId!.id
      expectTypeOf(
        useCollectionMap(query(typed, where('text', '==', 'a'))).value.someId
      ).toEqualTypeOf<TodoI | undefined>()
      expectTypeOf(
        useCollectionMap(() => typed, {
          target: ref<Partial<Record<string, TodoI>>>({}),
        }).value.someId
      ).toEqualTypeOf<TodoI | undefined>()

      const numbers = todos.withConverter<number, DocumentData>({
        toFirestore: (n) => ({ n }),
        fromFirestore: (snapshot) => snapshot.data().n as number,
      })
      expectTypeOf(useCollectionMap(numbers).value.someId).toEqualTypeOf<
        number | undefined
      >()
      // @ts-expect-error: a map, not a list
      void useCollectionMap(numbers).value.length.toFixed()
    })
  }
)
