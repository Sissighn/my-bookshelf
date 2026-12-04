import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, expect, test, vi } from 'vitest'
import { books } from '../fixtures/library.js'

const key = 'my-bookshelf:library:v1'
let legacy
beforeEach(() => {
  vi.resetModules()
  legacy = new Map()
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('localStorage', { getItem: (name) => legacy.get(name) ?? null })
})

test('loads empty storage, saves in IndexedDB and loads after module restart', async () => {
  let storage = await import('../../src/lib/storage.js')
  expect(await storage.loadLibrary()).toBeNull()
  const saved = { books: [{ ...books[0], coverFacing: true }], decorations: [{ id: 'deco-1', type: 'fawn' }] }
  await storage.saveLibrary(saved)
  vi.resetModules()
  storage = await import('../../src/lib/storage.js')
  expect(await storage.loadLibrary()).toEqual(saved)
})

test('migrates legacy JSON into IndexedDB only once and handles corrupt input', async () => {
  const storage = await import('../../src/lib/storage.js')
  legacy.set(key, '{')
  expect(storage.loadLegacyLibrary()).toBeNull()
  legacy.set(key, JSON.stringify({ books }))
  expect(await storage.loadLibrary()).toEqual({ books })
  legacy.delete(key)
  expect(await storage.loadLibrary()).toEqual({ books })
})

test('retries opening IndexedDB after a failure', async () => {
  const real = indexedDB
  const failedRequest = { error: new Error('Database unavailable') }
  vi.stubGlobal('indexedDB', { open: () => {
    queueMicrotask(() => failedRequest.onerror())
    return failedRequest
  } })
  const storage = await import('../../src/lib/storage.js')
  await expect(storage.loadLibrary()).rejects.toThrow('Database unavailable')
  vi.stubGlobal('indexedDB', real)
  await expect(storage.loadLibrary()).resolves.toBeNull()
})
