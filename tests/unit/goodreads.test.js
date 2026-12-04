import { expect, test } from 'vitest'
import { buildFilters, filterBooks, parseGoodreadsCsv, prettifyShelf } from '../../src/lib/goodreads.js'

test('reads Goodreads metadata, quoted values, BOM and optional columns', async () => {
  const csv = `\uFEFFBook Id, Title ,Author,ISBN,ISBN13,Bookshelves,Exclusive Shelf,My Rating,Average Rating,Number of Pages,Original Publication Year,Year Published
1," The Left Hand of Darkness ",Ursula K. Le Guin,"=""0-441-47812-3""","=""978-0-441-47812-5""","read, sci-fi , favorites",read,5,4.3,304,1969,2019
,Second title,,invalid,,,,bad,,bad,,2001
3, ,,invalid,,,,,,,,
`
  const result = await parseGoodreadsCsv(csv)
  expect(result.skipped).toBe(1)
  expect(result.books[0]).toMatchObject({
    id: '1', title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', isbn: '9780441478125', alternateIsbn: '0441478123',
    exclusiveShelf: 'read', shelves: ['sci-fi', 'favorites'], myRating: 5, averageRating: 4.3, pages: 304, year: '1969',
  })
  expect(result.books[1]).toMatchObject({ id: '1-Second title', author: 'Unknown', isbn: '', year: '2001', myRating: 0, pages: 0, shelves: [] })
})

test.each([
  ['Author\nOctavia Butler', 'no “Title” column found'],
  ['Title,Author\n ,Octavia Butler', 'No books found'],
])('rejects unusable input with an explanation', async (input, expected) => {
  await expect(parseGoodreadsCsv(input)).rejects.toThrow(expected)
})

test('builds counts by reading status and shelf, then filters case-insensitively', () => {
  const books = [
    { title: 'Kindred', author: 'Octavia Butler', exclusiveShelf: 'read', shelves: ['sci-fi', 'classics'] },
    { title: 'Parable of the Sower', author: 'Octavia Butler', exclusiveShelf: 'currently-reading', shelves: ['sci-fi'] },
    { title: 'Ficciones', author: 'Jorge Luis Borges', exclusiveShelf: 'to-read', shelves: ['classics'] },
    { title: 'Another', author: 'Someone', exclusiveShelf: 'borrowed', shelves: ['anthologies'] },
  ]
  const filters = buildFilters(books)
  expect(filters.map(({ id, count }) => [id, count])).toEqual([
    ['all', 4], ['exclusive:currently-reading', 1], ['exclusive:read', 1], ['exclusive:to-read', 1], ['exclusive:borrowed', 1],
    ['shelf:classics', 2], ['shelf:sci-fi', 2], ['shelf:anthologies', 1],
  ])
  expect(filterBooks(books, { query: '  BUTLER ', filter: filters[5] })).toEqual([books[0]])
  expect(filterBooks(books, { query: '', filter: filters[1] })).toEqual([books[1]])
  expect(filterBooks(books, { query: 'absent' })).toEqual([])
  expect(prettifyShelf('read_again--later')).toBe('Read Again Later')
})
