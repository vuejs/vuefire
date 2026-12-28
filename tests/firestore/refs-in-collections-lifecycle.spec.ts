import { ref, watch } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bindCollection } from '../../src/firestore/bind'
import { ops } from '../../src/firestore/useFirestoreRef'

const snapshots = vi.hoisted(() => {
  type Listener = (snapshot: unknown) => void

  return {
    collections: [] as Listener[],
    documents: new Map<string, Listener[]>(),
  }
})

vi.mock('firebase/firestore', () => {
  class Timestamp {}
  class GeoPoint {}

  return {
    Timestamp,
    GeoPoint,
    getDoc: vi.fn(),
    getDocs: vi.fn(),
    onSnapshot: (
      source: { path: string; type: string },
      next: (snapshot: unknown) => void
    ) => {
      const listeners =
        source.type === 'document'
          ? snapshots.documents.get(source.path) || []
          : snapshots.collections

      listeners.push(next)
      if (source.type === 'document') {
        snapshots.documents.set(source.path, listeners)
      }

      return () => {
        const index = listeners.indexOf(next)
        if (index >= 0) listeners.splice(index, 1)
      }
    },
  }
})

function documentReference(path: string) {
  return {
    type: 'document',
    path,
    converter: null,
    withConverter(converter: unknown) {
      return { ...this, converter }
    },
  }
}

const collectionReference = {
  type: 'collection',
  path: 'messages',
}

function emitCollection(
  changes: Array<{
    type: string
    oldIndex: number
    newIndex: number
    doc: {
      id: string
      ref: { path: string }
      data: () => Record<string, unknown>
    }
  }>
) {
  const snapshot = {
    docChanges: () => changes,
  }
  Array.from(snapshots.collections).forEach((listener) => listener(snapshot))
}

function emitDocument(path: string, data: Record<string, unknown>) {
  const snapshot = {
    exists: () => true,
    data: () => data,
  }
  const listeners = snapshots.documents.get(path)
  if (listeners) Array.from(listeners).forEach((listener) => listener(snapshot))
}

function messageChange(
  type: string,
  data: Record<string, unknown>,
  { id = 'message-1', parent = 'messages', oldIndex = 0, newIndex = 0 } = {}
) {
  return {
    type,
    oldIndex: type === 'added' ? -1 : oldIndex,
    newIndex,
    doc: { id, ref: { path: `${parent}/${id}` }, data: () => data },
  }
}

function bindMessages({ wait = true }: { wait?: boolean } = {}) {
  const target = ref<unknown[]>([])
  let resolveBinding!: (value: unknown) => void
  let rejectBinding!: (reason: unknown) => void
  let resolvedWith: unknown
  const promise = new Promise((resolve, reject) => {
    resolveBinding = (value) => {
      resolvedWith ??= JSON.parse(JSON.stringify(value))
      resolve(value)
    }
    rejectBinding = reject
  })

  const stop = bindCollection(
    target,
    collectionReference as never,
    ops,
    resolveBinding,
    rejectBinding,
    { maxRefDepth: 2, wait }
  )

  return {
    promise,
    stop,
    target,
    resolvedWith: () => resolvedWith,
  }
}

describe('Firestore nested reference lifecycle', () => {
  beforeEach(() => {
    snapshots.collections.length = 0
    snapshots.documents.clear()
  })

  it('waits for distinct collection group documents with the same ID', async () => {
    const { promise, stop, resolvedWith } = bindMessages()
    emitCollection([
      messageChange(
        'added',
        { name: 'A' },
        { parent: 'orders/a/items', id: '1' }
      ),
      messageChange(
        'added',
        { sender: documentReference('agents/a1') },
        {
          parent: 'orders/b/items',
          id: '1',
          newIndex: 1,
        }
      ),
    ])
    expect(resolvedWith()).toBeUndefined()
    emitDocument('agents/a1', { name: 'B' })
    expect(resolvedWith()).toEqual([{ name: 'A' }, { sender: { name: 'B' } }])
    await promise
    stop()
  })

  it('rejects the binding when a nested document converter throws', async () => {
    const { promise, stop, target } = bindMessages()
    const sender = documentReference('agents/a1')
    const error = new Error('Invalid sender')

    try {
      emitCollection([messageChange('added', { sender })])
      const listeners = snapshots.documents.get(sender.path)
      expect(listeners).toHaveLength(1)
      listeners![0]({
        exists: () => true,
        data() {
          throw error
        },
      })

      await expect(promise).rejects.toBe(error)
      expect(target.value).toEqual([])
    } finally {
      stop()
    }
  })

  it.each([true, false])(
    'rejects and stops the binding when a converter throws (wait: %s)',
    async (wait) => {
      const { promise, target } = bindMessages({ wait })
      const error = new Error('Invalid message')
      const invalid = messageChange('added', {}, { newIndex: 1 })
      invalid.doc.data = () => {
        throw error
      }

      emitCollection([
        messageChange('added', { sender: documentReference('agents/a1') }),
        invalid,
        messageChange('added', { text: 'last' }, { newIndex: 2 }),
      ])

      await expect(promise).rejects.toBe(error)
      expect(target.value).toEqual(wait ? [] : [{ sender: 'agents/a1' }])
      expect(snapshots.collections).toEqual([])
      expect([...snapshots.documents.values()].flat()).toEqual([])
    }
  )

  it.each([true, false])(
    'ignores the rest of a snapshot once a converter stops the binding (wait: %s)',
    async (wait) => {
      const { promise, stop, target } = bindMessages({ wait })
      emitCollection([])
      await promise

      const stopping = messageChange('added', {}, { id: 'message-2' })
      stopping.doc.data = () => {
        stop(true)
        return { sender: documentReference('agents/a2') }
      }
      emitCollection([
        messageChange('added', { sender: documentReference('agents/a1') }),
        stopping,
        messageChange(
          'added',
          { sender: documentReference('agents/a3') },
          { id: 'message-3' }
        ),
      ])

      expect(target.value).toEqual([])
      expect([...snapshots.documents.values()].flat()).toEqual([])
    }
  )

  it('counts repeated snapshots only once while other references are pending', async () => {
    const { promise, stop, resolvedWith } = bindMessages()
    const members = Array.from({ length: 100 }, (_, i) =>
      documentReference(`members/${i}`)
    )
    emitCollection([messageChange('added', { members })])
    for (let i = 99; i > 0; i--) {
      emitDocument(`members/${i}`, { id: i })
    }
    emitDocument('members/1', { id: 1, updated: true })
    expect(resolvedWith()).toBeUndefined()
    emitDocument('members/0', { id: 0 })
    await promise
    expect(resolvedWith()).toEqual([
      {
        members: members.map((_, id) =>
          id === 1 ? { id, updated: true } : { id }
        ),
      },
    ])
    stop()
  })

  it.each([true, false])(
    'drops the previous nested owner as soon as its path changes (wait: %s)',
    async (wait) => {
      const { target, promise, stop } = bindMessages({ wait })
      const row = (path: string) => ({
        items: [{ owner: documentReference(path) }],
      })
      emitCollection([messageChange('added', row('agents/a1'))])
      emitDocument('agents/a1', { name: 'Ada' })
      await promise
      expect(target.value).toEqual([{ items: [{ owner: { name: 'Ada' } }] }])

      emitCollection([messageChange('modified', row('agents/a2'))])
      expect(target.value).toEqual([{ items: [{ owner: 'agents/a2' }] }])
      emitDocument('agents/a1', { name: 'Old' })
      expect(target.value).toEqual([{ items: [{ owner: 'agents/a2' }] }])
      emitDocument('agents/a2', { name: 'Bob' })
      expect(target.value).toEqual([{ items: [{ owner: { name: 'Bob' } }] }])
      stop()
    }
  )

  it('waits for a new reference after replacing an already resolved one', async () => {
    const { promise, stop, resolvedWith } = bindMessages()
    const owner = documentReference('members/owner')
    emitCollection([
      messageChange('added', { owner, sender: documentReference('agents/a1') }),
    ])
    emitDocument('agents/a1', { name: 'Ada' })
    emitCollection([
      messageChange('modified', {
        owner,
        sender: documentReference('agents/a2'),
      }),
    ])
    emitDocument('members/owner', { name: 'Alice' })
    expect(resolvedWith()).toBeUndefined()
    emitDocument('agents/a2', { name: 'Bob' })
    await promise
    expect(resolvedWith()).toEqual([
      { owner: { name: 'Alice' }, sender: { name: 'Bob' } },
    ])
    stop()
  })

  it('waits for a replacement key before publishing the initial row', async () => {
    const { promise, stop, resolvedWith } = bindMessages()
    emitCollection([
      messageChange('added', { sender: documentReference('agents/a1') }),
    ])
    emitCollection([
      messageChange('modified', { owner: documentReference('agents/a2') }),
    ])
    expect(resolvedWith()).toBeUndefined()
    emitDocument('agents/a2', { name: 'Bob' })
    await promise
    expect(resolvedWith()).toEqual([{ owner: { name: 'Bob' } }])
    stop()
  })

  it('resolves when a reference path changes during the initial snapshot', async () => {
    const { promise, stop, target } = bindMessages()

    emitCollection([
      messageChange('added', {
        sender: documentReference('agents/a1'),
        updatedBy: documentReference('members/m1'),
      }),
    ])
    emitDocument('agents/a1', { name: 'Ada' })

    emitCollection([
      messageChange('modified', {
        sender: documentReference('agents/a1'),
        updatedBy: documentReference('members/m2'),
      }),
    ])
    emitDocument('members/m2', { name: 'Bob' })

    await promise
    expect(target.value).toHaveLength(1)
    stop()
  })

  it('resolves when a document is removed before its references', async () => {
    const { promise, stop, target } = bindMessages()

    const data = { sender: documentReference('agents/a1') }
    emitCollection([messageChange('added', data)])
    emitCollection([messageChange('removed', data)])

    await promise
    expect(target.value).toHaveLength(0)
    stop()
  })

  it('waits for a replacement row added in the same snapshot as a removal', async () => {
    const { promise, stop, target, resolvedWith } = bindMessages()
    const firstRow = { sender: documentReference('agents/a1') }
    const replacement = { sender: documentReference('agents/a2') }

    emitCollection([messageChange('added', firstRow)])
    emitCollection([
      messageChange('removed', firstRow),
      messageChange('added', replacement, { id: 'message-2' }),
    ])

    expect(resolvedWith()).toBeUndefined()
    expect(target.value).toEqual([])

    emitDocument('agents/a2', { name: 'Bob' })
    await promise
    expect(resolvedWith()).toEqual([{ sender: { name: 'Bob' } }])
    stop()
  })

  it('waits for rows added before the first publication', async () => {
    const { promise, stop, resolvedWith } = bindMessages()

    emitCollection([
      messageChange('added', { sender: documentReference('agents/a1') }),
    ])
    emitCollection([
      messageChange(
        'added',
        { sender: documentReference('agents/a2') },
        { id: 'message-2', newIndex: 1 }
      ),
    ])
    emitDocument('agents/a1', { name: 'Ada' })
    expect(resolvedWith()).toBeUndefined()

    emitDocument('agents/a2', { name: 'Bob' })
    await promise
    expect(resolvedWith()).toEqual([
      { sender: { name: 'Ada' } },
      { sender: { name: 'Bob' } },
    ])
    stop()
  })

  it('waits again when a resolved row receives a new reference before publication', async () => {
    const { promise, stop, resolvedWith } = bindMessages()

    emitCollection([
      messageChange('added', { sender: documentReference('agents/a1') }),
      messageChange(
        'added',
        { sender: documentReference('agents/a2') },
        { id: 'message-2', newIndex: 1 }
      ),
    ])
    emitDocument('agents/a1', { name: 'Ada' })
    emitCollection([
      messageChange('modified', { sender: documentReference('agents/a3') }),
    ])
    emitDocument('agents/a2', { name: 'Bob' })
    expect(resolvedWith()).toBeUndefined()

    emitDocument('agents/a3', { name: 'Charlie' })
    await promise
    expect(resolvedWith()).toEqual([
      { sender: { name: 'Charlie' } },
      { sender: { name: 'Bob' } },
    ])
    stop()
  })

  it('resolves when a reference disappears during the initial snapshot', async () => {
    const { promise, stop, target } = bindMessages()

    emitCollection([
      messageChange('added', {
        sender: documentReference('agents/a1'),
        summary: documentReference('summaries/s1'),
      }),
    ])
    emitDocument('agents/a1', { name: 'Ada' })

    emitCollection([
      messageChange('modified', {
        sender: documentReference('agents/a1'),
      }),
    ])

    await promise
    expect(target.value).toEqual([{ sender: { name: 'Ada' } }])
    stop()
  })

  it('rebinds nested references when a collection document moves', async () => {
    const { promise, stop, target } = bindMessages()

    emitCollection([
      messageChange(
        'added',
        { sender: documentReference('agents/a1') },
        { id: 'message-1', newIndex: 0 }
      ),
      messageChange(
        'added',
        { sender: documentReference('agents/a2') },
        { id: 'message-2', newIndex: 1 }
      ),
    ])
    emitDocument('agents/a1', {
      name: 'Ada',
      createdBy: documentReference('members/m1'),
    })
    emitDocument('agents/a2', {
      name: 'Bob',
      createdBy: documentReference('members/m2'),
    })
    emitDocument('members/m1', { name: 'Alice' })
    emitDocument('members/m2', { name: 'Bruno' })
    await promise

    emitCollection([
      messageChange(
        'modified',
        { sender: documentReference('agents/a1') },
        { id: 'message-1', oldIndex: 0, newIndex: 1 }
      ),
    ])
    expect(target.value[1]).toEqual({
      sender: { name: 'Ada', createdBy: { name: 'Alice' } },
    })

    emitDocument('agents/a1', {
      name: 'Ada moved',
      createdBy: documentReference('members/m3'),
    })
    emitDocument('members/m3', { name: 'Charlie' })

    expect(target.value).toEqual([
      {
        sender: { name: 'Bob', createdBy: { name: 'Bruno' } },
      },
      {
        sender: { name: 'Ada moved', createdBy: { name: 'Charlie' } },
      },
    ])
    stop()
  })

  it('does not resolve early when a document is removed after resolving', async () => {
    const { promise, stop, resolvedWith } = bindMessages()

    emitCollection([
      messageChange(
        'added',
        { sender: documentReference('agents/a1') },
        { id: 'message-1', newIndex: 0 }
      ),
      messageChange(
        'added',
        { sender: documentReference('agents/a2') },
        { id: 'message-2', newIndex: 1 }
      ),
    ])
    emitDocument('agents/a2', { name: 'Bob' })
    emitCollection([
      messageChange(
        'removed',
        { sender: documentReference('agents/a2') },
        { id: 'message-2', oldIndex: 1 }
      ),
    ])
    emitDocument('agents/a1', { name: 'Ada' })

    await promise
    expect(resolvedWith()).toEqual([{ sender: { name: 'Ada' } }])
    stop()
  })

  it('restores resolved parent data before a nested listener writes', async () => {
    const { promise, stop, target } = bindMessages()

    emitCollection([
      messageChange('added', {
        sender: documentReference('agents/a1'),
      }),
    ])
    emitDocument('agents/a1', {
      name: 'Ada',
      createdBy: documentReference('members/m1'),
    })
    emitDocument('members/m1', { name: 'Alice' })
    await promise

    const message = target.value[0] as { sender: unknown }
    message.sender = 'agents/a1'
    expect(() =>
      emitDocument('members/m1', { name: 'Alice updated' })
    ).not.toThrow()
    expect(message.sender).toEqual({
      name: 'Ada',
      createdBy: { name: 'Alice updated' },
    })
    stop()
  })

  it('keeps the restored data when a watcher stops the binding', async () => {
    const { promise, stop, target } = bindMessages()

    emitCollection([
      messageChange('added', { sender: documentReference('agents/a1') }),
    ])
    emitDocument('agents/a1', {
      name: 'Ada',
      createdBy: documentReference('members/m1'),
    })
    emitDocument('members/m1', { name: 'Alice' })
    await promise

    const message = target.value[0] as { sender: unknown }
    message.sender = 'agents/a1'
    watch(target, () => stop(), { deep: true, flush: 'sync' })
    emitDocument('members/m1', { name: 'Alice updated' })

    expect(message.sender).toEqual({
      name: 'Ada',
      createdBy: { name: 'Alice' },
    })
  })

  describe('siblings shifted while pending', () => {
    it('keeps a pending row bound when a document is added before it', async () => {
      const { promise, stop, target } = bindMessages()

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', newIndex: 0 }
        ),
      ])

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', newIndex: 0 }
        ),
      ])

      emitDocument('agents/a1', { name: 'Ada' })
      emitDocument('agents/a2', { name: 'Bob' })

      await promise
      expect(target.value).toEqual([
        { sender: { name: 'Ada' } },
        { sender: { name: 'Bob' } },
      ])
      stop()
    })

    it('keeps a pending row bound when a document is added before it without wait', async () => {
      const { promise, stop, target } = bindMessages({ wait: false })

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', newIndex: 0 }
        ),
      ])

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', newIndex: 0 }
        ),
      ])

      emitDocument('agents/a1', { name: 'Ada' })
      emitDocument('agents/a2', { name: 'Bob' })

      await promise
      expect(target.value).toEqual([
        { sender: { name: 'Ada' } },
        { sender: { name: 'Bob' } },
      ])
      stop()
    })

    it('keeps a pending row bound when a document before it is removed', async () => {
      const { promise, stop, target } = bindMessages()

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', newIndex: 0 }
        ),
        messageChange(
          'added',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', newIndex: 1 }
        ),
      ])
      emitDocument('agents/a1', { name: 'Ada' })

      emitCollection([
        messageChange(
          'removed',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', oldIndex: 0 }
        ),
      ])
      emitDocument('agents/a2', { name: 'Bob' })

      await promise
      expect(target.value).toEqual([{ sender: { name: 'Bob' } }])
      stop()
    })

    it('keeps a pending row bound when a document before it is removed without wait', async () => {
      const { promise, stop, target } = bindMessages({ wait: false })

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', newIndex: 0 }
        ),
        messageChange(
          'added',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', newIndex: 1 }
        ),
      ])
      emitDocument('agents/a1', { name: 'Ada' })

      emitCollection([
        messageChange(
          'removed',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', oldIndex: 0 }
        ),
      ])
      emitDocument('agents/a2', { name: 'Bob' })

      await promise
      expect(target.value).toEqual([{ sender: { name: 'Bob' } }])
      stop()
    })

    it('keeps a pending row bound when another document moves across it', async () => {
      const { promise, stop, target } = bindMessages()

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', newIndex: 0 }
        ),
        messageChange(
          'added',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', newIndex: 1 }
        ),
      ])
      emitDocument('agents/a1', { name: 'Ada' })
      emitDocument('agents/a2', { name: 'Bob' })
      await promise

      // message-1 points at a document that has not been received yet
      emitCollection([
        messageChange(
          'modified',
          { sender: documentReference('agents/a3') },
          { id: 'message-1', oldIndex: 0, newIndex: 0 }
        ),
      ])

      // message-2 moves before it, shifting the still pending message-1
      emitCollection([
        messageChange(
          'modified',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', oldIndex: 1, newIndex: 0 }
        ),
      ])

      emitDocument('agents/a3', { name: 'Charlie' })

      expect(target.value).toEqual([
        { sender: { name: 'Bob' } },
        { sender: { name: 'Charlie' } },
      ])
      stop()
    })

    it('keeps a pending row bound when two documents are added before it at once', async () => {
      const { promise, stop, target } = bindMessages()

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a3') },
          { id: 'message-3', newIndex: 0 }
        ),
      ])

      emitCollection([
        messageChange(
          'added',
          { sender: documentReference('agents/a1') },
          { id: 'message-1', newIndex: 0 }
        ),
        messageChange(
          'added',
          { sender: documentReference('agents/a2') },
          { id: 'message-2', newIndex: 1 }
        ),
      ])

      emitDocument('agents/a1', { name: 'Ada' })
      emitDocument('agents/a2', { name: 'Bob' })
      emitDocument('agents/a3', { name: 'Charlie' })

      await promise
      expect(target.value).toEqual([
        { sender: { name: 'Ada' } },
        { sender: { name: 'Bob' } },
        { sender: { name: 'Charlie' } },
      ])
      stop()
    })
  })
})
