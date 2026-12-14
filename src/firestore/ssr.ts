import * as sdk from 'firebase/firestore'

// Older Firebase SDKs don't export vectors or BSON types. Look them up via a
// dynamic key so bundlers (Rollup / Rolldown) don't emit IMPORT_IS_UNDEFINED
// warnings when building against Firebase 9-12.
function optionalExport<K extends keyof typeof sdk>(
  name: K
): (typeof sdk)[K] | undefined {
  return (sdk as Record<string, any>)[name]
}

export function serializeFirestoreValue(value: unknown) {
  if (!value || typeof value !== 'object') return
  if (value instanceof sdk.Bytes)
    return ['Bytes', value.toBase64(), value.subtype] as const
  const VectorValue = optionalExport('VectorValue')
  if (VectorValue && value instanceof VectorValue)
    return ['Vector', value.toArray()] as const
  const BsonObjectId = optionalExport('BsonObjectId')
  if (BsonObjectId && value instanceof BsonObjectId)
    return ['ObjectId', value.value] as const
  const BsonTimestamp = optionalExport('BsonTimestamp')
  if (BsonTimestamp && value instanceof BsonTimestamp)
    return ['BsonTimestamp', value.seconds, value.increment] as const
  const Decimal128Value = optionalExport('Decimal128Value')
  if (Decimal128Value && value instanceof Decimal128Value)
    return ['Decimal128', value.stringValue] as const
  const Int32Value = optionalExport('Int32Value')
  if (Int32Value && value instanceof Int32Value)
    return ['Int32', value.value] as const
  const RegexValue = optionalExport('RegexValue')
  if (RegexValue && value instanceof RegexValue)
    return ['Regex', value.pattern, value.options] as const
  const MinKey = optionalExport('MinKey')
  if (MinKey && value instanceof MinKey) return ['MinKey'] as const
  const MaxKey = optionalExport('MaxKey')
  if (MaxKey && value instanceof MaxKey) return ['MaxKey'] as const
}

export function parseFirestoreValue(
  data: NonNullable<ReturnType<typeof serializeFirestoreValue>>
): object {
  switch (data[0]) {
    case 'Bytes':
      return sdk.Bytes.fromBase64String(data[1], data[2])
    case 'Vector':
      return optionalExport('vector')!(data[1])
    case 'ObjectId':
      return new (optionalExport('BsonObjectId')!)(data[1])
    case 'BsonTimestamp':
      return new (optionalExport('BsonTimestamp')!)(data[1], data[2])
    case 'Decimal128':
      return new (optionalExport('Decimal128Value')!)(data[1])
    case 'Int32':
      return new (optionalExport('Int32Value')!)(data[1])
    case 'Regex':
      return new (optionalExport('RegexValue')!)(data[1], data[2])
    case 'MinKey':
      return optionalExport('MinKey')!.instance()
    case 'MaxKey':
      return optionalExport('MaxKey')!.instance()
  }
}
