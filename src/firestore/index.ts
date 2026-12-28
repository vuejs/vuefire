import {
  CollectionReference,
  type DocumentData,
  DocumentReference,
  type Firestore,
  Query,
  getFirestore,
} from 'firebase/firestore'
import { ref, shallowRef } from 'vue-demi'
import { useFirebaseApp } from '../app'
import { getFirestoreContext } from './context'
import { getDatabaseId } from './databaseId'
import type { _Nullable, MaybeRefOrGetter } from '../shared'
import {
  VueFirestoreDocumentData,
  VueFirestoreQueryData,
  _InferReferenceType,
  _RefFirestore,
  _useFirestoreRef,
  _UseFirestoreRefOptions,
} from './useFirestoreRef'
import type { _ToDocumentMap } from './bind'

export interface UseCollectionOptions<TData = unknown>
  extends _UseFirestoreRefOptions<TData> {}
export type { _RefFirestore, VueFirestoreDocumentData, VueFirestoreQueryData }

/**
 * Creates a reactive collection (usually an array) of documents from a collection ref or a query from Firestore. Extracts the type of the
 * query or converter.
 *
 * @param collectionRef - query or collection
 * @param options - optional options
 */
export function useCollection<
  // explicit generic as unknown to allow arbitrary types like numbers or strings
  R extends CollectionReference<unknown> | Query<unknown>,
>(
  collectionRef: MaybeRefOrGetter<_Nullable<R>>,
  options?: UseCollectionOptions<_InferReferenceType<R>[]>
): _RefFirestore<_InferReferenceType<R>[]>

/**
 * Creates a reactive collection (usually an array) of documents from a collection ref or a query from Firestore.
 * Accepts a generic to **enforce the type** of the returned Ref. Note you can (and probably should) use
 * `.withConverter()` to have stricter type safe version of a collection reference.
 *
 * @param collectionRef - query or collection
 * @param options - optional options
 */
export function useCollection<T>(
  collectionRef: MaybeRefOrGetter<
    _Nullable<CollectionReference<unknown> | Query<unknown>>
  >,
  options?: UseCollectionOptions<T[]>
): _RefFirestore<VueFirestoreQueryData<T>>

export function useCollection<T>(
  collectionRef: MaybeRefOrGetter<
    _Nullable<CollectionReference<unknown> | Query<unknown>>
  >,
  options?: UseCollectionOptions<T[]>
): _RefFirestore<VueFirestoreQueryData<T>> {
  return _useFirestoreRef(collectionRef, {
    target: ref([]),
    ...options,
  }) as _RefFirestore<VueFirestoreQueryData<T>>
}

export interface UseCollectionMapOptions<TData = unknown>
  extends _UseFirestoreRefOptions<TData> {}

/**
 * Documents of a collection or query keyed by their ID.
 */
export type VueFirestoreQueryMap<T = DocumentData> = Partial<
  Record<string, VueFirestoreQueryData<T>[number]>
>

const toDocumentMap: _ToDocumentMap = (rows, data) => {
  // without a prototype, IDs like `constructor` don't find inherited members
  const map: Record<string, unknown> = Object.create(null)
  // Nuxt cannot identify a collection map by its SSR key alone.
  Object.defineProperty(map, Symbol.for('vuefire:collection-map'), {
    value: true,
  })
  rows.forEach(({ id }, index) => {
    if (process.env.NODE_ENV !== 'production' && id in map) {
      console.warn(
        `[VueFire] useCollectionMap(): several documents have the ID "${id}" and only the last one is kept. Use useCollection() to keep them all.`
      )
    }
    map[id] = data[index]
  })
  // Even a user-provided deep ref must not proxy IDs like `hasOwnProperty`.
  return Object.preventExtensions(map)
}

/**
 * Creates a reactive object of documents, keyed by document ID, from a collection ref or a query from Firestore.
 * Extracts the type of the query or converter. JavaScript lists array-index keys first.
 * Use `useCollection()` if the order of the documents matters.
 *
 * @param collectionRef - query or collection
 * @param options - optional options
 */
export function useCollectionMap<
  // explicit generic as unknown to allow arbitrary types like numbers or strings
  R extends CollectionReference<unknown> | Query<unknown>,
>(
  collectionRef: MaybeRefOrGetter<_Nullable<R>>,
  options?: UseCollectionMapOptions<
    Partial<Record<string, _InferReferenceType<R>>>
  >
): _RefFirestore<Partial<Record<string, _InferReferenceType<R>>>>

/**
 * Creates a reactive object of documents, keyed by document ID, from a collection ref or a query from Firestore.
 * Accepts a generic to **enforce the type** of the documents. Note you can (and probably should) use
 * `.withConverter()` to have stricter type safe version of a collection reference.
 *
 * @param collectionRef - query or collection
 * @param options - optional options
 */
export function useCollectionMap<T>(
  collectionRef: MaybeRefOrGetter<
    _Nullable<CollectionReference<unknown> | Query<unknown>>
  >,
  options?: UseCollectionMapOptions<VueFirestoreQueryMap<T>>
): _RefFirestore<VueFirestoreQueryMap<T>>

export function useCollectionMap<T>(
  collectionRef: MaybeRefOrGetter<
    _Nullable<CollectionReference<unknown> | Query<unknown>>
  >,
  options?: UseCollectionMapOptions<VueFirestoreQueryMap<T>>
): _RefFirestore<VueFirestoreQueryMap<T>> {
  return _useFirestoreRef(collectionRef, {
    target: shallowRef(toDocumentMap([], [])),
    ...options,
    toMap: toDocumentMap,
  }) as _RefFirestore<VueFirestoreQueryMap<T>>
}

export interface UseDocumentOptions<TData = unknown>
  extends _UseFirestoreRefOptions<TData> {}

/**
 * Creates a reactive document from a document ref from Firestore. Automatically extracts the type of the converter or
 * the document.
 *
 * @param documentRef - document reference
 * @param options - optional options
 */
export function useDocument<
  // explicit generic as unknown to allow arbitrary types like numbers or strings
  R extends DocumentReference<unknown>,
>(
  documentRef: MaybeRefOrGetter<_Nullable<R>>,
  options?: UseDocumentOptions<_InferReferenceType<R>>
): _RefFirestore<_InferReferenceType<R> | undefined> // this one can't be null or should be specified in the converter

/**
 * Creates a reactive collection (usually an array) of documents from a collection ref or a query from Firestore.
 * Accepts a generic to **enforce the type** of the returned Ref. Note you can (and probably should) use
 * `.withConverter()` to have stricter type safe version of a collection reference.
 *
 * @param documentRef - query or collection
 * @param options - optional options
 */
export function useDocument<T>(
  documentRef: MaybeRefOrGetter<_Nullable<DocumentReference>>,
  options?: UseDocumentOptions<T>
): _RefFirestore<VueFirestoreDocumentData<T> | undefined>

export function useDocument<T>(
  documentRef: MaybeRefOrGetter<_Nullable<DocumentReference<unknown>>>,
  options?: UseDocumentOptions<T>
): _RefFirestore<VueFirestoreDocumentData<T> | undefined> {
  // no unwrapRef to have a simpler type
  return _useFirestoreRef(documentRef, options) as _RefFirestore<
    VueFirestoreDocumentData<T>
  >
}

export interface UseFirestoreOptions {
  /** Firebase app name. Omit to use the current app. */
  appName?: string
  /** Firestore database ID. Use `(default)` to override a Nuxt database setting. */
  databaseId?: string
}

/**
 * Retrieves a Firestore instance. A string always selects a Firebase app.
 * Use `useFirestore({ databaseId: 'archive' })` to select a named database.
 *
 * @throws If the database ID is empty or the SDK ignores it.
 */
export function useFirestore(
  options?: string | UseFirestoreOptions
): Firestore {
  const { appName, databaseId: requested } =
    typeof options === 'string' ? { appName: options } : (options ?? {})
  const app = useFirebaseApp(appName)
  const context = getFirestoreContext(app)
  // Explicit app selection keeps the SDK default, even for the installed app.
  const databaseId =
    requested === undefined && !appName ? context?.databaseId : requested
  if (databaseId === undefined || databaseId === '(default)')
    return getFirestore(app)
  if (typeof databaseId !== 'string' || !databaseId.trim()) {
    throw new TypeError('[VueFire] databaseId must be a non-empty string.')
  }

  const db = getFirestore(app, databaseId)
  // Older SDKs silently ignore the second argument.
  if (getDatabaseId(db)?.database !== databaseId) {
    throw new Error(
      '[VueFire] Could not select the requested databaseId. Use a Firebase SDK that supports named databases.'
    )
  }
  context?.connect?.(db)
  return db
}
