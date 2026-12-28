import {
  BsonObjectId,
  BsonTimestamp,
  Bytes,
  Decimal128Value,
  GeoPoint,
  getDoc,
  Int32Value,
  MaxKey,
  MinKey,
  RegexValue,
  Timestamp,
  vector,
} from 'firebase/firestore'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  extractRefs,
  firestoreDefaultConverter,
} from '../../src/firestore/utils'
import { globalFirestoreOptions } from '../../src'
import { setupFirestoreRefs } from '../utils'

describe('Firestore and Database utils', () => {
  const { collection, doc, addDoc } = setupFirestoreRefs()

  const collectionRef = collection()

  let docRef = doc()
  beforeEach(async () => {
    // fresh document for each test
    docRef = doc()
  })

  async function addDocToCollection() {
    const forSnapshot = await addDoc(collectionRef, {
      n: 42,
      is: true,
      items: [{ text: 'foo' }],
      ref: docRef,
    })
    return await getDoc(forSnapshot.withConverter(firestoreDefaultConverter))
  }

  it('createSnapshot adds an id', async () => {
    const snapshot = await addDocToCollection()
    expect(snapshot.data()?.id).not.toBeFalsy()
  })

  it('id is not enumerable', async () => {
    const snapshot = await addDocToCollection()
    expect(Object.keys(snapshot.data() ?? {}).includes('id')).toBe(false)
  })

  it('contains all the data', async () => {
    const snapshot = await addDocToCollection()
    expect(snapshot.data()).toEqual({
      n: 42,
      is: true,
      items: [{ text: 'foo' }],
      ref: expect.objectContaining({ path: docRef.path }),
    })
  })

  it.each([0, false, 'label', null, undefined])(
    'preserves primitive converter output (%s)',
    (value) => {
      expect(extractRefs(value, {}, globalFirestoreOptions)).toEqual([
        value,
        {},
      ])
    }
  )

  it('extracts refs from documents', async () => {
    const [noRefsDoc, refs] = extractRefs(
      {
        n: 42,
        is: true,
        items: [{ text: 'foo' }],
        ref: docRef,
      },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc.ref).toBe(docRef.path)
    expect(refs).toEqual({
      ref: expect.objectContaining({ id: docRef.id }),
    })
  })

  it('keeps Dates when extracting refs', () => {
    const d = new Date()
    const [doc, refs] = extractRefs(
      {
        foo: 1,
        bar: d,
      },
      {},
      globalFirestoreOptions
    )
    expect(doc.foo).toBe(1)
    expect(doc.bar).toBe(d)
    expect(refs).toEqual({})
  })

  it('keeps Timestamps when extracting refs', () => {
    const d = new Timestamp(10, 10)
    const [doc, refs] = extractRefs(
      {
        foo: 1,
        bar: d,
      },
      {},
      globalFirestoreOptions
    )
    expect(doc.foo).toBe(1)
    expect(doc.bar).toBe(d)
    expect(refs).toEqual({})
  })

  it('keeps GeoPoints when extracting refs', () => {
    const d = new GeoPoint(2, 48)
    const [doc, refs] = extractRefs(
      {
        foo: 1,
        bar: d,
      },
      {},
      globalFirestoreOptions
    )
    expect(doc.foo).toBe(1)
    expect(doc.bar).toBe(d)
    expect(refs).toEqual({})
  })

  it.each([
    ['Bytes', Bytes.fromBase64String('AQID')],
    ['VectorValue', vector([1, 2, 3])],
    ['BsonObjectId', new BsonObjectId('507f1f77bcf86cd799439011')],
    ['BsonTimestamp', new BsonTimestamp(1, 2)],
    ['Decimal128Value', new Decimal128Value('1.5')],
    ['Int32Value', new Int32Value(42)],
    ['RegexValue', new RegexValue('^a', 'i')],
    ['MinKey', MinKey.instance()],
    ['MaxKey', MaxKey.instance()],
  ])('keeps %s when extracting refs', (_name, value) => {
    const [doc, refs] = extractRefs(
      {
        foo: 1,
        bar: value,
        nested: { bar: value },
        arr: [value],
      },
      {},
      globalFirestoreOptions
    )
    expect(doc.foo).toBe(1)
    expect(doc.bar).toBe(value)
    expect(doc.nested.bar).toBe(value)
    expect(doc.arr[0]).toBe(value)
    expect(refs).toEqual({})
  })

  it('extracts refs nested in objects without a prototype', () => {
    const nested = Object.create(null)
    nested.ref = docRef
    const [noRefsDoc, refs] = extractRefs(
      { obj: nested },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc.obj.ref).toBe(docRef.path)
    expect(refs).toEqual({
      'obj.ref': expect.objectContaining({ id: docRef.id }),
    })
  })

  it('keeps nested class instances as values', () => {
    class Profile {
      constructor(public team: unknown) {}
    }
    const profile = new Profile(docRef)
    const [noRefsDoc, refs] = extractRefs(
      { profile },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc.profile).toBe(profile)
    expect(refs).toEqual({})
  })

  it('extract object nested refs from document', () => {
    const [noRefsDoc, refs] = extractRefs(
      {
        obj: {
          ref: docRef,
        },
      },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc.obj.ref).toBe(docRef.path)
    expect(refs).toEqual({
      'obj.ref': expect.objectContaining({ id: docRef.id }),
    })
  })

  it('works with null', () => {
    const [noRefsDoc, refs] = extractRefs(
      {
        a: null,
        nested: {
          a: null,
        },
      },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc).toEqual({
      a: null,
      nested: {
        a: null,
      },
    })
    expect(refs).toEqual({})
  })

  it('extract deep object nested refs from document', () => {
    const [noRefsDoc, refs] = extractRefs(
      {
        obj: {
          nested: {
            ref: docRef,
          },
        },
      },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc.obj.nested.ref).toBe(docRef.path)
    expect(refs).toEqual({
      'obj.nested.ref': expect.objectContaining({ id: docRef.id }),
    })
  })

  it('checks both the nested array position and the document path before reusing data', () => {
    const next = doc()
    const previous = { name: 'Ada' }
    const [, bound] = extractRefs(
      { first: docRef, second: next },
      {},
      globalFirestoreOptions
    )
    const [data, refs] = extractRefs(
      { items: [{ owner: next }, { owner: docRef }, { owner: next }] },
      {
        'items.0.owner': { ref: bound.first, data: () => previous },
        'items.1.owner': { ref: bound.first, data: () => previous },
        'items.2.owner': { ref: bound.second, data: () => null },
      },
      globalFirestoreOptions
    )
    expect(data.items[0].owner).toBe(next.path)
    expect(data.items[1].owner).toBe(previous)
    expect(data.items[2].owner).toBeNull()
    expect(refs['items.0.owner'].path).toBe(next.path)
  })

  it('extracts refs from array', async () => {
    const docRef2 = await addDoc(collectionRef, {})
    const [noRefsDoc, refs] = extractRefs(
      {
        arr: [docRef, docRef2, docRef],
      },
      {},
      globalFirestoreOptions
    )
    expect(noRefsDoc.arr[0]).toBe(docRef.path)
    expect(noRefsDoc.arr[1]).toBe(docRef2.path)
    expect(noRefsDoc.arr[2]).toBe(docRef.path)
    expect(refs).toEqual({
      'arr.0': expect.objectContaining({ id: docRef.id }),
      'arr.1': expect.objectContaining({ id: docRef2.id }),
      'arr.2': expect.objectContaining({ id: docRef.id }),
    })
  })

  it('keeps non enumerable properties', () => {
    const obj = {}
    Object.defineProperty(obj, 'bar', {
      value: 'foo',
      enumerable: false,
    })
    const [noRefsDoc, refs] = extractRefs(obj, {}, globalFirestoreOptions)
    expect(Object.getOwnPropertyDescriptor(noRefsDoc, 'bar')).toEqual({
      value: 'foo',
      enumerable: false,
      configurable: false,
      writable: false,
    })
    expect(refs).toEqual({})
  })
})
