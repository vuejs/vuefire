// Shared by the build plugin and (as a type only) the runtime fallback.
export const optionalExports = [
  'VectorValue',
  'vector',
  'BsonObjectId',
  'BsonTimestamp',
  'Decimal128Value',
  'Int32Value',
  'RegexValue',
  'MinKey',
  'MaxKey',
] as const satisfies readonly (keyof typeof import('firebase/firestore'))[]
