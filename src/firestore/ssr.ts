import * as sdk from 'firebase/firestore'

// Older Firebase SDKs don't export vectors or BSON types. Check the namespace
// at runtime instead of requiring those named exports at module load time.
export function serializeFirestoreValue(value: unknown) {
  if (!value || typeof value !== 'object') return
  if (value instanceof sdk.Bytes)
    return ['Bytes', value.toBase64(), value.subtype] as const
  if (sdk.VectorValue && value instanceof sdk.VectorValue)
    return ['Vector', value.toArray()] as const
  if (sdk.BsonObjectId && value instanceof sdk.BsonObjectId)
    return ['ObjectId', value.value] as const
  if (sdk.BsonTimestamp && value instanceof sdk.BsonTimestamp)
    return ['BsonTimestamp', value.seconds, value.increment] as const
  if (sdk.Decimal128Value && value instanceof sdk.Decimal128Value)
    return ['Decimal128', value.stringValue] as const
  if (sdk.Int32Value && value instanceof sdk.Int32Value)
    return ['Int32', value.value] as const
  if (sdk.RegexValue && value instanceof sdk.RegexValue)
    return ['Regex', value.pattern, value.options] as const
  if (sdk.MinKey && value instanceof sdk.MinKey) return ['MinKey'] as const
  if (sdk.MaxKey && value instanceof sdk.MaxKey) return ['MaxKey'] as const
}

export function parseFirestoreValue(
  data: NonNullable<ReturnType<typeof serializeFirestoreValue>>
): object {
  switch (data[0]) {
    case 'Bytes':
      return sdk.Bytes.fromBase64String(data[1], data[2])
    case 'Vector':
      return sdk.vector(data[1])
    case 'ObjectId':
      return new sdk.BsonObjectId(data[1])
    case 'BsonTimestamp':
      return new sdk.BsonTimestamp(data[1], data[2])
    case 'Decimal128':
      return new sdk.Decimal128Value(data[1])
    case 'Int32':
      return new sdk.Int32Value(data[1])
    case 'Regex':
      return new sdk.RegexValue(data[1], data[2])
    case 'MinKey':
      return sdk.MinKey.instance()
    case 'MaxKey':
      return sdk.MaxKey.instance()
  }
}
