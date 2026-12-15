import {
  Query,
  DocumentReference,
  CollectionReference,
  DocumentData,
  GeoPoint,
  FirestoreDataConverter,
  Timestamp,
} from 'firebase/firestore'
import { isDocumentRef, isPOJO, isUnsafeKey } from '../shared'
import { serializeFirestoreValue, parseFirestoreValue } from './ssr'
import { VueFirestoreDocumentData } from '.'
import type { _UseFirestoreRefOptions } from './useFirestoreRef'
import { _FirestoreRefOptionsWithDefaults } from './bind'

export type FirestoreReference = Query | DocumentReference | CollectionReference

/**
 * Default converter for Firestore data. Can be overridden globally by setting `globalFirestoreOptions.converter`.
 */
export const firestoreDefaultConverter: FirestoreDataConverter<VueFirestoreDocumentData> =
  {
    toFirestore(data) {
      // this is okay because we declare other properties as non-enumerable
      return data as DocumentData
    },
    fromFirestore(snapshot, options) {
      return snapshot.exists()
        ? (Object.defineProperties(snapshot.data(options)!, {
            id: { value: snapshot.id },
            // TODO: check if worth adding or should be through an option
            // It could also be an example in the docs about converters
            // $meta: {
            //   value: snapshot.metadata,
            // },
            // $ref: { get: () => snapshot.ref },
          }) as VueFirestoreDocumentData)
        : null
    },
  }

type Subscriptions = Record<
  string,
  { path: string; data: () => DocumentData | null }
>
type ExtractedRefs = Record<string, DocumentReference>

export function extractRefs(
  doc: DocumentData,
  subs: Subscriptions,
  options: _FirestoreRefOptionsWithDefaults
): [DocumentData, ExtractedRefs]
export function extractRefs(
  doc: unknown,
  subs: Subscriptions,
  options: _FirestoreRefOptionsWithDefaults
): [unknown, ExtractedRefs]
export function extractRefs(
  doc: unknown,
  subs: Subscriptions,
  options: _FirestoreRefOptionsWithDefaults
): [unknown, ExtractedRefs] {
  if (!isPOJO(doc)) return [doc, {}]

  const dataAndRefs: [DocumentData, ExtractedRefs] = [{}, {}]

  function recursiveExtract(
    doc: DocumentData,
    path: string,
    result: [DocumentData, ExtractedRefs]
  ): void {
    const [data, refs] = result
    // Add all properties that are not enumerable (not visible in the for loop)
    // getOwnPropertyDescriptors does not exist on IE
    Object.getOwnPropertyNames(doc).forEach((propertyName) => {
      if (isUnsafeKey(propertyName)) return
      const descriptor = Object.getOwnPropertyDescriptor(doc, propertyName)
      if (descriptor && !descriptor.enumerable) {
        Object.defineProperty(data, propertyName, descriptor)
      }
    })

    // recursively traverse doc to copy values and extract references
    for (const key in doc) {
      if (!Object.prototype.hasOwnProperty.call(doc, key) || isUnsafeKey(key)) {
        continue
      }
      const ref: unknown = doc[key]
      if (ref == null) {
        data[key] = ref
      } else if (isDocumentRef(ref)) {
        // key for the subscription
        const refSubKey = path + key
        // A nested array can change documents at the same index. Preserve
        // resolved values (including null) only for the same document.
        const sub = Object.prototype.hasOwnProperty.call(subs, refSubKey)
          ? subs[refSubKey]
          : undefined
        data[key] = sub?.path === ref.path ? sub.data() : ref.path
        refs[refSubKey] = ref.converter
          ? ref
          : ref.withConverter(
              options.converter as FirestoreDataConverter<DocumentData>
            )
      } else if (Array.isArray(ref)) {
        data[key] = Array(ref.length)
        recursiveExtract(ref, path + key + '.', [data[key], refs])
      } else if (isPOJO(ref)) {
        // dive into nested refs, class instances (Timestamp, Bytes, BSON types...) are values
        data[key] = {}
        recursiveExtract(ref, path + key + '.', [data[key], refs])
      } else {
        data[key] = ref
      }
    }
  }

  recursiveExtract(doc, '', dataAndRefs)

  return dataAndRefs
}

/**
 * Custom stringifier for [devalue](https://github.com/Rich-Harris/devalue) to support Firestore Timestamp and GeoPoint
 * on SSR.
 */
export const devalueCustomStringifiers = {
  FirestoreValue: serializeFirestoreValue,
  TimeStamp: (data: unknown) => data instanceof Timestamp && data.toJSON(),
  GeoPoint: (data: unknown) => data instanceof GeoPoint && data.toJSON(),
}

/**
 * Custom parsers for [devalue](https://github.com/Rich-Harris/devalue) to support Firestore Timestamp and GeoPoint on
 * SSR.
 */
export const devalueCustomParsers = {
  FirestoreValue: parseFirestoreValue,
  TimeStamp: (data: ReturnType<Timestamp['toJSON']>) =>
    new Timestamp(data.seconds, data.nanoseconds),

  GeoPoint: (data: ReturnType<GeoPoint['toJSON']>) =>
    new GeoPoint(data.latitude, data.longitude),
}
