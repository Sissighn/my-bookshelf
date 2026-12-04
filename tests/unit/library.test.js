import { describe, expect, test } from 'vitest'
import { addGoodreadsBooks, moveShelfItem, parseBackup, removeFromLibrary, saveArrangement, shelfItems } from '../../src/lib/library.js'
import { backup, books } from '../fixtures/library.js'

const lamp = { id: 'deco-1', type: 'lamp' }
const third = { id: '303', title: 'Middlemarch', author: 'George Eliot' }

describe('shelf arrangement and Goodreads merges', () => {
  const original = {
    books: [{ ...books[0], title: 'My edition', coverFacing: true, notes: 'Keep this' }, books[1]],
    decorations: [lamp],
    shelfOrder: ['202', lamp.id, '101'],
  }

  test('only adds unseen IDs, preserving the order, edits and decoration positions', () => {
    const updated = addGoodreadsBooks(original, [...books, third, third])
    expect(updated.books).toEqual([...original.books, third])
    expect(shelfItems(updated).map(({ id }) => id)).toEqual(['202', lamp.id, '101', third.id])
    expect(addGoodreadsBooks(updated, books)).toBe(updated)
    expect(addGoodreadsBooks(null, books)).toEqual({ books })
  })

  test('remembers removed books across subsequent imports', () => {
    const updated = removeFromLibrary(original, '202')
    expect(updated).toMatchObject({ books: [original.books[0]], removedBookIds: ['202'], shelfOrder: [lamp.id, '101'] })
    expect(addGoodreadsBooks(updated, books)).toBe(updated)
  })

  test('moves items both directions and handles no-ops', () => {
    const items = shelfItems(original)
    const moved = moveShelfItem(items, '202', '101', 'after')
    expect(moved.map(({ id }) => id)).toEqual([lamp.id, '101', '202'])
    expect(moveShelfItem(moved, '202', lamp.id, 'before')).toEqual(items)
    expect(moveShelfItem(items, '202', '202', 'after')).toBe(items)
    expect(moveShelfItem(items, 'missing', '202', 'after')).toBe(items)
    expect(moveShelfItem(items, '202', lamp.id, 'before')).toBe(items)
    expect(saveArrangement(original, moved)).toMatchObject({ books: original.books, decorations: [lamp], shelfOrder: [lamp.id, '101', '202'] })
    expect(saveArrangement(original, [{ id: '202', book: books[1] }])).toMatchObject({ decorations: [], shelfOrder: [] })
  })
})

describe('backups', () => {
  test('restores old backups and normalizes optional metadata', () => {
    const result = parseBackup(backup({ books: [{ id: 'old', title: 'Old edition', pages: 'bad', shelves: ['classic', null], coverFacing: 'yes', coverImage: 'https://invalid.test/cover.png' }] }))
    expect(result.books[0]).toMatchObject({ author: 'Unknown', exclusiveShelf: 'to-read', pages: 0, shelves: ['classic'], coverFacing: false, coverImage: '', coverId: null })
    expect(result).toMatchObject({ decorations: [], removedBookIds: [], shelfOrder: [] })
  })

  test('restores selected covers, removed IDs and valid item order', () => {
    const result = parseBackup(backup({
      books: [{ ...books[0], coverFacing: true, coverId: 84, coverImage: 'data:image/png;base64,cGljdHVyZQ==' }],
      decorations: [lamp], shelfOrder: [lamp.id, 'invalid', '101', lamp.id], removedBookIds: ['old', 'old', null, '101'],
    }))
    expect(result).toMatchObject({ decorations: [lamp], removedBookIds: ['old'], shelfOrder: [lamp.id, '101'] })
    expect(result.books[0]).toMatchObject({ coverFacing: true, coverId: 84, coverImage: expect.stringMatching(/^data:image/) })
  })

  test.each([
    ['invalid JSON', '{'],
    ['wrong version', JSON.stringify({ format: 'my-bookshelf', version: 2, books })],
    ['two books with one ID', backup({ books: [books[0], books[0]] })],
    ['blank title', backup({ books: [{ id: 'x', title: ' ' }] })],
    ['unknown decoration', backup({ books, decorations: [{ ...lamp, type: 'unknown' }] })],
    ['collision across item types', backup({ books, decorations: [{ ...lamp, id: '101' }] })],
  ])('rejects %s', (_description, input) => {
    expect(() => parseBackup(input)).toThrow()
  })
})
