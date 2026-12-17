import { Timestamp, GeoPoint } from 'firebase/firestore'
import { markRaw } from 'vue'
import { devalueCustomParsers, devalueCustomStringifiers } from 'vuefire'
import {
  definePayloadPlugin,
  definePayloadReducer,
  definePayloadReviver,
} from '#imports'

export default definePayloadPlugin(() => {
  // Earlier VueFire versions only provide Timestamp and GeoPoint handlers.
  if (devalueCustomStringifiers.FirestoreValue) {
    definePayloadReducer(
      'FirestoreValue',
      devalueCustomStringifiers.FirestoreValue
    )
    definePayloadReviver(
      'FirestoreValue',
      (data: Parameters<typeof devalueCustomParsers.FirestoreValue>[0]) =>
        markRaw(devalueCustomParsers.FirestoreValue(data))
    )
  }

  definePayloadReducer(
    'FirebaseTimestamp',
    (data: unknown) => data instanceof Timestamp && data.toJSON()
  )
  definePayloadReviver(
    'FirebaseTimestamp',
    (data: ReturnType<Timestamp['toJSON']>) => {
      return markRaw(new Timestamp(data.seconds, data.nanoseconds))
    }
  )

  definePayloadReducer(
    'FirebaseGeoPoint',
    (data: unknown) => data instanceof GeoPoint && data.toJSON()
  )
  definePayloadReviver(
    'FirebaseGeoPoint',
    (data: ReturnType<GeoPoint['toJSON']>) => {
      return markRaw(new GeoPoint(data.latitude, data.longitude))
    }
  )
})
