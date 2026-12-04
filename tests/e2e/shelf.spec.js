import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { importFile, mockExternalRequests } from '../fixtures/browser.js'
import { backup, books, csv } from '../fixtures/library.js'

const book = (page, title) => page.locator('main').getByRole('button', { name: new RegExp(`^${title} by `) })
const cells = (page) => page.locator('main [data-shelf-item]')
const order = (page) => cells(page).evaluateAll((items) => items.map((item) => item.dataset.shelfItem))

test.beforeEach(async ({ page, baseURL }) => {
  await mockExternalRequests(page, baseURL)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Add book' })).toBeEnabled()
})

async function importBooks(page) {
  await importFile(page, 'library.csv', csv)
  await expect(page.getByRole('status')).toHaveText(/Added 2 new books/)
}

test('imports a Goodreads export, searches titles and authors, and applies filters', async ({ page }) => {
  await importBooks(page)
  await expect.poll(() => order(page)).toEqual(['101', '202'])
  const search = page.getByRole('searchbox', { name: 'Search by title or author' })
  await search.fill(' JORGE ')
  await expect(book(page, 'Ficciones')).toBeVisible()
  await expect(book(page, 'Piranesi')).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear search' }).click()
  const filters = page.getByRole('navigation', { name: 'Filter by shelf' })
  await filters.getByRole('button', { name: 'Read', exact: true }).click()
  await expect(book(page, 'Piranesi')).toBeVisible()
  await expect(book(page, 'Ficciones')).toHaveCount(0)
  await filters.getByRole('button', { name: 'Classics' }).click()
  await expect(book(page, 'Ficciones')).toBeVisible()
  await search.fill('Nothing matches')
  await expect(page.getByText('Nothing on this shelf.')).toBeVisible()
  await importFile(page, 'invalid.csv', 'Author\nExample')
  await expect(page.getByRole('alert')).toContainText('no “Title” column')
  expect(await order(page)).toEqual([])
})

test('opens the 3D preview, toggles the front cover and retains it after reload', async ({ page }) => {
  await importBooks(page)
  await book(page, 'Piranesi').click()
  const detail = page.getByRole('dialog', { name: 'Piranesi' })
  await expect(detail.locator('.book-solid')).toHaveAttribute('data-open', 'true')
  await detail.getByRole('button', { name: 'Close cover' }).click()
  await expect(detail.locator('.book-solid')).toHaveAttribute('data-open', 'false')
  await detail.getByRole('button', { name: 'Open cover' }).click()
  await expect(detail.getByRole('button', { name: 'Close cover' })).toBeVisible()
  await detail.getByRole('button', { name: 'Show cover on shelf' }).click()
  const front = page.locator('[data-shelf-item="101"]')
  await expect(front).toHaveAttribute('data-book-facing', 'cover')
  await expect.poll(() => front.locator('img').evaluate((image) => image.naturalWidth)).toBeGreaterThan(1)
  await expect(front.locator('img')).toHaveCSS('object-fit', 'contain')
  await expect(page.locator('[data-shelf-item="202"]')).toHaveAttribute('data-book-facing', 'spine')
  await page.reload()
  await expect(front).toHaveAttribute('data-book-facing', 'cover')
  await book(page, 'Piranesi').click()
  await detail.getByRole('button', { name: 'Show spine on shelf' }).click()
  await expect(front).toHaveAttribute('data-book-facing', 'spine')
})

test('accepts a dropped Goodreads export and displays a readable cover when art is missing', async ({ page }) => {
  await page.route('https://covers.openlibrary.org/**', (route) => route.fulfill({ status: 404 }))
  const missingCoverCsv = csv.replace('9781635575637', '9780000001234')
  const transfer = await page.evaluateHandle((text) => {
    const data = new DataTransfer()
    data.items.add(new File([text], 'goodreads.csv', { type: 'text/csv' }))
    return data
  }, missingCoverCsv)
  try {
    await page.locator('main').dispatchEvent('dragover', { dataTransfer: transfer })
    await expect(page.getByText('Drop a Goodreads CSV or a shelf backup')).toBeVisible()
    await page.locator('main').dispatchEvent('drop', { dataTransfer: transfer })
    await expect(page.getByRole('status')).toHaveText(/Added 2 new books/)
  } finally {
    await transfer.dispose()
  }
  await book(page, 'Piranesi').click()
  await page.getByRole('button', { name: 'Show cover on shelf' }).click()
  const front = page.locator('[data-shelf-item="101"]')
  await expect(front).toHaveAttribute('data-book-facing', 'cover')
  await expect(front.getByRole('button').getByText('Piranesi', { exact: true })).toBeVisible()
  await expect(front.getByRole('button').getByText('Susanna Clarke', { exact: true })).toBeVisible()
  await expect(front.locator('img')).toHaveCount(0)
})

test('recovers covers after an ISBN rate limit and loads offscreen covers on scroll', async ({ page }) => {
  const requested = []
  await page.route((url) => url.hostname === 'covers.openlibrary.org' && url.pathname.includes('/isbn/9780000001234-'),
    (route) => route.fulfill({ status: 403 }))
  await page.route('https://openlibrary.org/search.json?**', (route) => {
    const { searchParams } = new URL(route.request().url())
    const title = searchParams.get('title')
    requested.push(title)
    const cover = { 'Fallback example': 901, 'Far down the shelf': 902 }[title]
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { docs: cover ? [
      { title, author_name: ['Other author'], cover_i: 999 },
      { title, author_name: ['Léa Writer'], cover_i: cover },
    ] : [] } })
  })
  const shelf = [
    { ...books[0], title: 'Fallback example', author: 'Lea Writer', isbn: '9780000001234' },
    ...Array.from({ length: 180 }, (_, index) => ({ id: `plain-${index}`, title: `Book ${index}`, author: 'Unknown' })),
    { ...books[1], title: 'Far down the shelf', author: 'Léa Writer' },
  ]
  await importFile(page, 'shelf.json', backup({ books: shelf }))
  const firstCover = page.locator('[data-shelf-item="101"] img')
  await expect(firstCover).toHaveAttribute('src', /\/b\/id\/901-M/)
  expect(requested).not.toContain('Far down the shelf')
  await page.locator('[data-shelf-item="202"]').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-shelf-item="202"] img')).toHaveAttribute('src', /\/b\/id\/902-M/)
})

test('records reading status and a half-star rating without reimporting on mobile or desktop', async ({ page }) => {
  await importFile(page, 'reading.csv', csv.replace('read,fantasy', 'currently-reading,fantasy'))
  const filters = page.getByRole('navigation', { name: 'Filter by shelf' })
  await filters.getByRole('button', { name: 'Currently Reading' }).click()
  await book(page, 'Piranesi').click()
  const dialog = page.getByRole('dialog', { name: 'Piranesi' })
  await dialog.getByLabel('Reading status').selectOption('read')
  await dialog.getByLabel('My rating').selectOption('4.5')
  await dialog.getByRole('button', { name: 'Save reading details' }).click()
  await expect(dialog).toHaveCount(0)
  await filters.getByRole('button', { name: 'Read', exact: true }).click()
  await expect(book(page, 'Piranesi')).toBeVisible()
  await page.reload()
  await book(page, 'Piranesi').click()
  await expect(dialog.getByLabel('Reading status')).toHaveValue('read')
  await expect(dialog.getByLabel('My rating')).toHaveValue('4.5')
})

test('adds, edits and removes books and uses picked and uploaded covers', async ({ page }) => {
  await importBooks(page)
  await page.getByRole('button', { name: 'Add book' }).click()
  let editor = page.getByRole('dialog', { name: 'Add a book' })
  await editor.getByLabel('Title', { exact: true }).fill('A new book')
  await editor.getByLabel('Author', { exact: true }).fill('Test author')
  await editor.getByLabel('Reading status').selectOption('currently-reading')
  await editor.getByLabel('Notes').fill('A private note')
  await editor.getByRole('button', { name: 'Find cover' }).click()
  await editor.getByRole('button', { name: 'Test edition Test author' }).click()
  await expect(editor.getByAltText('Selected cover')).toHaveAttribute('src', /\/333-M\.jpg/)
  await editor.getByRole('button', { name: 'Save book' }).click()
  const detail = page.getByRole('dialog', { name: 'A new book' })
  await expect(detail.getByText('A private note')).toBeVisible()
  await detail.getByRole('button', { name: 'Edit book' }).click()
  editor = page.getByRole('dialog', { name: 'Edit book' })
  await editor.getByLabel('Title', { exact: true }).fill('Edited book')
  const image = await readFile(new URL('../../public/icons/bookshelf-512.png', import.meta.url))
  await editor.locator('input[type=file]').setInputFiles({ name: 'cover.png', buffer: image, mimeType: 'image/png' })
  await expect(editor.getByAltText('Selected cover')).toHaveAttribute('src', /^data:image\/jpeg/)
  await editor.getByRole('button', { name: 'Save book' }).click()
  await page.getByRole('dialog', { name: 'Edited book' }).getByRole('button', { name: 'Edit book' }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Remove book' }).click()
  await expect(book(page, 'Edited book')).toHaveCount(0)
  await expect(cells(page)).toHaveCount(2)
})

test('keeps custom order, decorations and removed books when reimporting, and restores them from a backup', async ({ page }) => {
  await importBooks(page)
  await page.getByRole('button', { name: 'Arrange shelf' }).click()
  await book(page, 'Ficciones').click()
  await page.getByRole('button', { name: 'Move left' }).click()
  await expect.poll(() => order(page)).toEqual(['202', '101'])
  await page.getByRole('button', { name: 'Deco', exact: true }).click()
  const tray = page.getByRole('region', { name: 'Shelf decorations' })
  await tray.getByRole('button', { name: 'Next decorations' }).click()
  await expect(tray.getByRole('button', { name: 'Previous decorations' })).toBeEnabled()
  await tray.getByRole('button', { name: 'Lamps', exact: true }).click()
  await tray.getByRole('button', { name: 'Tiffany lamp', exact: true }).click()
  await book(page, 'Piranesi').click()
  await expect(cells(page)).toHaveCount(3)
  const mixedOrder = await order(page)
  expect(mixedOrder).toEqual(['202', expect.stringMatching(/^deco-/), '101'])
  await page.getByRole('button', { name: 'Done arranging' }).click()

  await importFile(page, 'library.csv', csv + '303,Middlemarch,George Eliot,,read,classics\n')
  await expect(page.getByRole('status')).toContainText('Added 1 new book')
  expect(await order(page)).toEqual([...mixedOrder, '303'])
  await book(page, 'Middlemarch').click()
  await page.getByRole('button', { name: 'Edit book' }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Remove book' }).click()
  await importFile(page, 'library.csv', csv + '303,Middlemarch,George Eliot,,read,classics\n')
  await expect(page.getByRole('status')).toContainText('No new books')
  expect(await order(page)).toEqual(mixedOrder)

  const more = page.getByRole('button', { name: 'More', exact: true })
  if (await more.isVisible()) await more.click()
  const event = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const download = await event
  expect(download.suggestedFilename()).toBe('my-bookshelf-backup.json')
  const exported = await readFile(await download.path(), 'utf8')
  expect(JSON.parse(exported)).toMatchObject({ removedBookIds: ['303'], shelfOrder: mixedOrder })
  await Promise.all([
    page.waitForEvent('dialog').then((dialog) => dialog.dismiss()),
    importFile(page, 'backup.json', backup({ books: [] })),
  ])
  expect(await order(page)).toEqual(mixedOrder)
  await Promise.all([
    page.waitForEvent('dialog').then((dialog) => dialog.accept()),
    importFile(page, 'backup.json', backup({ books: [] })),
  ])
  await expect(cells(page)).toHaveCount(0)
  await importFile(page, 'backup.json', exported)
  await expect.poll(() => order(page)).toEqual(mixedOrder)
})

test('rejects opaque decoration uploads, crops transparent ones and removes them', async ({ page }) => {
  await importBooks(page)
  await page.getByRole('button', { name: 'Deco', exact: true }).click()
  await page.getByRole('button', { name: 'Upload deco' }).click()
  const dialog = page.getByRole('dialog', { name: 'Upload deco' })
  await dialog.getByLabel('Name').fill('Paper star')
  const png = async (opaque) => Buffer.from(await page.evaluate((opaque) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 50
    const context = canvas.getContext('2d')
    context.fillStyle = '#ee9866'
    if (opaque) context.fillRect(0, 0, 50, 50)
    else context.fillRect(10, 12, 30, 25)
    return canvas.toDataURL('image/png').split(',')[1]
  }, opaque), 'base64')
  const upload = dialog.getByLabel('Image with a transparent background')
  await upload.setInputFiles({ name: 'opaque.png', mimeType: 'image/png', buffer: await png(true) })
  await dialog.getByRole('button', { name: 'Choose placement' }).click()
  await expect(dialog.getByRole('alert')).toContainText('with a transparent background')
  await upload.setInputFiles({ name: 'star.png', mimeType: 'image/png', buffer: await png(false) })
  await dialog.getByLabel('Shelf size').selectOption('small')
  await dialog.getByRole('button', { name: 'Choose placement' }).click()
  await page.getByRole('button', { name: 'Place at end' }).click()
  const decoration = page.locator('main').getByRole('button', { name: 'Paper star' })
  await expect.poll(() => decoration.locator('img').evaluate((img) => [img.naturalWidth, img.naturalHeight])).toEqual([30, 25])
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Remove deco' }).click()
  await expect(decoration).toHaveCount(0)
})

test('persists a theme override and wraps a long shelf within the viewport', async ({ page, browserName }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const toggle = page.getByRole('button', { name: 'Dark mode' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const longShelf = Array.from({ length: 85 }, (_, index) => ({ ...books[1], id: String(index), title: `Book ${index}` }))
  await importFile(page, 'long.json', backup({ books: longShelf }))
  await expect(cells(page)).toHaveCount(longShelf.length)
  const rows = await cells(page).evaluateAll((items) => new Set(items.map((item) => Math.round(item.getBoundingClientRect().bottom))).size)
  expect(rows).toBeGreaterThan(1)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  if (browserName === 'chromium') {
    const edge = await cells(page).evaluateAll((items) => items.reduce((rightmost, item) =>
      item.getBoundingClientRect().right > rightmost.getBoundingClientRect().right ? item : rightmost).dataset.shelfItem)
    const cell = page.locator(`[data-shelf-item="${edge}"]`)
    await cell.getByRole('button').hover()
    const card = cell.locator('[data-book-hover-card]')
    await expect(card).toHaveCSS('opacity', '1')
    expect(await card.evaluate((element) => element.getBoundingClientRect().right <= document.documentElement.clientWidth)).toBe(true)
  }
})

test('drags a catalog decoration between books with a mouse', { tag: '@chromium' }, async ({ page }) => {
  await importBooks(page)
  await page.getByRole('button', { name: 'Deco', exact: true }).click()
  const target = page.locator('[data-shelf-item="202"]')
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  await page.getByRole('button', { name: 'Tiffany lamp', exact: true }).dragTo(target, { targetPosition: { x: 2, y: box.height - 10 } })
  await expect.poll(() => order(page)).toEqual(['101', expect.stringMatching(/^deco-/), '202'])
})

test('places a decoration by dragging with a touch pointer', { tag: '@chromium' }, async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true })
  try {
    const page = await context.newPage()
    await mockExternalRequests(page, baseURL)
    await page.goto(baseURL)
    await page.getByRole('button', { name: 'Add book' }).waitFor()
    await importBooks(page)
    await page.getByRole('button', { name: 'Deco', exact: true }).tap()
    const source = await page.getByRole('button', { name: 'Tiffany lamp', exact: true }).boundingBox()
    const target = await page.locator('[data-shelf-item="202"]').boundingBox()
    const start = { x: source.x + source.width / 2, y: source.y + source.height / 2 }
    const end = { x: target.x + 3, y: target.y + target.height - 20 }
    const session = await context.newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
    const steps = 6
    for (let step = 1; step <= steps; step++) {
      const x = start.x + (end.x - start.x) * step / steps
      const y = start.y + (end.y - start.y) * step / steps
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => order(page)).toEqual(['101', expect.stringMatching(/^deco-/), '202'])
  } finally {
    await context.close()
  }
})
