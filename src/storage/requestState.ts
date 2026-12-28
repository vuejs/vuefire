import type { StorageError } from 'firebase/storage'
import { ref, shallowRef } from 'vue-demi'

export const NO_INITIAL_VALUE = Symbol()

/** Loading and error state of the latest request of a binding. */
export function createRequestState() {
  const pending = ref(false)
  const error = shallowRef<StorageError>()
  return {
    pending,
    error,
    // Publishing the promise or pending flag can synchronously start another request.
    start(isCurrent: () => boolean, isPending: boolean) {
      if (isCurrent()) pending.value = isPending
      if (isCurrent()) error.value = undefined
    },
    // A synchronous watcher can start another request between the two writes.
    settle(isCurrent: () => boolean, reason?: unknown) {
      if (isCurrent()) error.value = reason as StorageError | undefined
      if (isCurrent()) pending.value = false
    },
  }
}
