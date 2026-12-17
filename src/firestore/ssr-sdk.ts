import * as sdk from 'firebase/firestore'
import type { optionalExports } from './ssr-exports'

// Keep this module independent so the Vite plugin can replace just the lookup.
// Dynamic access avoids missing export warnings on older Firebase SDKs.
export function optionalExport<K extends (typeof optionalExports)[number]>(
  name: K
): (typeof sdk)[K] | undefined {
  return sdk[name]
}
