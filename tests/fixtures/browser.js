import { readFile } from 'node:fs/promises'

const sampleImage = await readFile(new URL('../../public/icons/bookshelf-192.png', import.meta.url))

export async function mockExternalRequests(target, baseURL) {
  const appOrigin = new URL(baseURL).origin
  await target.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === appOrigin) return route.continue()
    if (url.hostname === 'covers.openlibrary.org') {
      return route.fulfill({ contentType: 'image/png', body: sampleImage })
    }
    if (url.hostname === 'openlibrary.org' && url.pathname === '/search.json') {
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { docs: [
        { key: '/works/test', title: 'Test edition', author_name: ['Test author'], cover_i: 333 },
        { key: '/works/without-cover', title: 'No cover available' },
      ] } })
    }
    return route.abort()
  })
}

export function importFile(page, name, text) {
  const mimeType = name.endsWith('.json') ? 'application/json' : 'text/csv'
  return page.getByLabel('Import CSV or backup', { exact: true }).setInputFiles({ name, mimeType, buffer: Buffer.from(text) })
}

export async function openSettings(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Settings', exact: true })
}

export async function chooseSetting(page, name) {
  await (await openSettings(page)).getByRole('button', { name, exact: true }).click()
}
