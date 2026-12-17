import {
  definePayloadPlugin,
  definePayloadReducer,
  definePayloadReviver,
} from '#imports'

// Document IDs also need to survive hydration in apps without Firestore.
export default definePayloadPlugin(() => {
  definePayloadReducer('DocumentData', (data: any) => {
    if (data && typeof data === 'object') {
      const idProp = Object.getOwnPropertyDescriptor(data, 'id')
      // we need the non enumerable id property as it's likely used
      if (idProp && !idProp.enumerable) {
        return {
          ...data,
          id: data.id,
        }
      }
    }
  })
  definePayloadReviver(
    'DocumentData',
    (data: string | Record<string, unknown>) => {
      const parsed = typeof data === 'string' ? JSON.parse(data) : data
      // preserve the non-enumerable property
      // we need to delete it first
      const idValue = parsed.id
      delete parsed.id
      return Object.defineProperty(parsed, 'id', {
        value: idValue,
      })
    }
  )
})
