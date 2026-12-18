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

// Building a query from a reactive collection can retain a proxy for the
// Firestore instance. Normalize only the comparison, never the SDK listener.
function queryIdentity(source: Query<unknown>): Query<unknown> {
  const query = toRaw(source).withConverter(null)
  const db = toRaw(query.firestore)
  return db === query.firestore
    ? query
    : Object.create(query, { firestore: { value: db } })
}

function findQuery(state: Denials, query: Query<unknown>) {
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
    const query = queryIdentity(source)
    const previous = findQuery(state, query)
    if (previous) state.queries.delete(previous)
    state.queries.set(Symbol(), query)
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
      : state.queries.size && findQuery(state, queryIdentity(source))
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
