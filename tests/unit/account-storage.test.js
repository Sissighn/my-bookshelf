import { beforeEach, expect, test, vi } from 'vitest'
import { createAccountStorage } from '../../src/lib/accountStorage.js'
import { books } from '../fixtures/library.js'

const { from } = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('../../src/lib/auth.js', () => ({ supabase: { from } }))

let query
beforeEach(() => {
  from.mockReset()
  query = { eq: vi.fn(), select: vi.fn(), insert: vi.fn(), update: vi.fn(), single: vi.fn(), maybeSingle: vi.fn() }
  for (const name of ['eq', 'select', 'insert', 'update']) query[name].mockReturnValue(query)
  from.mockReturnValue(query)
})

test('uses the account owner and inserts an initial revision for an empty shelf', async () => {
  query.maybeSingle.mockResolvedValue({ data: null })
  query.single.mockResolvedValue({ data: { revision: 1 } })
  const storage = createAccountStorage('owner-1')
  await expect(storage.load()).resolves.toBeNull()
  expect(from).toHaveBeenCalledWith('bookshelves')
  expect(query.eq).toHaveBeenCalledWith('user_id', 'owner-1')
  await storage.save({ books })
  expect(query.insert).toHaveBeenCalledWith({ user_id: 'owner-1', library: { books }, revision: 1 })
})

test('restores normalized data and serializes versioned writes', async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: { revision: 3, library: { books } } })
  const storage = createAccountStorage('owner-1')
  expect((await storage.load()).books[0].coverFacing).toBe(false)
  let completeFirst
  query.maybeSingle.mockImplementationOnce(() => new Promise((resolve) => { completeFirst = resolve }))
    .mockResolvedValueOnce({ data: { revision: 5 } })
  const first = storage.save({ books: [books[0]] })
  const second = storage.save({ books })
  const waited = storage.waitForSave()
  await vi.waitFor(() => expect(query.update).toHaveBeenCalledTimes(1))
  completeFirst({ data: { revision: 4 } })
  await Promise.all([first, second, waited])
  expect(query.update.mock.calls.map(([payload]) => payload.revision)).toEqual([4, 5])
  expect(query.eq.mock.calls.filter(([field]) => field === 'revision')).toEqual([['revision', 3], ['revision', 4]])
})

test('distinguishes write conflicts and can retry a failed write', async () => {
  query.single.mockResolvedValueOnce({ error: { code: '23505' } }).mockResolvedValueOnce({ data: { revision: 1 } })
  const storage = createAccountStorage('owner-1')
  await expect(storage.save({ books })).rejects.toMatchObject({ name: 'ShelfConflictError' })
  await expect(storage.waitForSave()).rejects.toMatchObject({ name: 'ShelfConflictError' })
  await storage.save({ books })
  query.maybeSingle.mockResolvedValueOnce({ data: null })
  await expect(storage.save({ books })).rejects.toMatchObject({ name: 'ShelfConflictError' })
  query.maybeSingle.mockResolvedValueOnce({ error: new Error('network failed') })
  await expect(storage.load()).rejects.toThrow('network failed')
})
