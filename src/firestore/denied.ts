import {
  queryEqual,
  type DocumentReference,
  type Firestore,
  type Query,
} from 'firebase/firestore'
import { toRaw } from 'vue-demi'
import { isClient } from '../shared'

type Source = DocumentReference<unknown> | Query<unknown>
interface Denials {
  documents: Map<string, symbol>
  queries: Map<symbol, Query<unknown>>
}

// The SDK cache belongs to the Firestore instance, not a component or converter.
const denied = new WeakMap<Firestore, Denials>()

function findQuery(state: Denials, source: Query<unknown>) {
  const query = toRaw(source).withConverter(null)
  for (const [id, other] of state.queries) {
    if (queryEqual(query, other)) return id
  }
}

export function denySource(source: Source) {
  if (!isClient) return
  const db = toRaw(source.firestore)
  let state = denied.get(db)
  if (!state) {
    state = { documents: new Map(), queries: new Map() }
    denied.set(db, state)
  }
  if (source.type === 'document') {
    state.documents.set(source.path, Symbol())
  } else {
    const previous = findQuery(state, source)
    if (previous) state.queries.delete(previous)
    state.queries.set(Symbol(), toRaw(source).withConverter(null))
  }
}

// Only the read started after this denial can lift it. An older callback
// must not dismiss a later denial of the same source.
export function pendingConfirmation(source: Source) {
  const db = toRaw(source.firestore)
  const state = denied.get(db)
  if (!state) return
  const id =
    source.type === 'document'
      ? state.documents.get(source.path)
      : state.queries.size && findQuery(state, source)
  if (!id) return
  return () => {
    if (source.type === 'document') {
      if (state.documents.get(source.path) === id)
        state.documents.delete(source.path)
    } else {
      state.queries.delete(id)
    }
    if (
      !state.documents.size &&
      !state.queries.size &&
      denied.get(db) === state
    )
      denied.delete(db)
  }
}
