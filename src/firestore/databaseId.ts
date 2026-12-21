import type { Firestore } from 'firebase/firestore'
import { toRaw } from 'vue-demi'
import { isObject } from '../shared'

// References may come directly from the SDK. Firestore exposes the database
// in its JSON representation but has no public database ID getter.
export function getDatabaseId(db: Firestore) {
  const json = toRaw(db)?.toJSON?.()
  if (isObject(json) && isObject(json.databaseId)) {
    const { database, projectId } = json.databaseId
    if (typeof database === 'string' && typeof projectId === 'string') {
      return { database, projectId, appName: db.app.name }
    }
  }
}
