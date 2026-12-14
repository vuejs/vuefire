// @vitest-environment node
import { parse, stringify } from 'devalue'
import {
  BsonObjectId,
  BsonTimestamp,
  Bytes,
  Decimal128Value,
  GeoPoint,
  Int32Value,
  MaxKey,
  MinKey,
  RegexValue,
  Timestamp,
  vector,
} from 'firebase/firestore'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { describe, expect, it } from 'vitest'
import { devalueCustomParsers, devalueCustomStringifiers } from '../../src'

describe('Firestore SSR values', () => {
  it.each([
    ['bytes', Bytes.fromBase64String('AQID', 3)],
    ['empty bytes', Bytes.fromBase64String('')],
    ['vector', vector([1, 2, 3])],
    ['object ID', new BsonObjectId('507f1f77bcf86cd799439011')],
    ['BSON timestamp', new BsonTimestamp(1, 2)],
    ['decimal', new Decimal128Value('1.5')],
    ['integer zero', new Int32Value(0)],
    ['regex', new RegexValue('^a', 'i')],
    ['minimum key', MinKey.instance()],
    ['maximum key', MaxKey.instance()],
    ['timestamp', new Timestamp(10, 42)],
    ['geo point', new GeoPoint(1, 2)],
  ] as const)('round-trips %s in a nested document', (_, value) => {
    const serialized = stringify({ fields: [value] }, devalueCustomStringifiers)
    const restored = parse(serialized, devalueCustomParsers).fields[0]
    expect(restored).toBeInstanceOf(value.constructor)
    expect(restored).toEqual(value)
  })

  it('bundles against Firebase 12 exports without missing export warnings', async () => {
    const warnings: Array<{ code?: string; message: string }> = []
    const firebase12 = '\0mock-firebase-12'
    let mocked = false
    await build({
      configFile: false,
      logLevel: 'silent',
      build: {
        write: false,
        lib: {
          entry: fileURLToPath(
            new URL('../../src/firestore/ssr.ts', import.meta.url)
          ),
          formats: ['es'],
        },
        rollupOptions: {
          onwarn(warning) {
            warnings.push({ code: warning.code, message: warning.message })
          },
        },
      },
      plugins: [
        {
          name: 'mock-firebase-12',
          // Vite would otherwise resolve and bundle the installed SDK first.
          enforce: 'pre',
          resolveId(id) {
            if (id === 'firebase/firestore') return firebase12
          },
          load(id) {
            if (id === firebase12) {
              mocked = true
              return 'export class Bytes {}; export class VectorValue {}; export function vector() {}'
            }
          },
        },
      ],
    })

    expect(mocked).toBe(true)
    // Rollup and Rolldown use different codes for a missing export.
    expect(warnings).toEqual([])
  })
})
