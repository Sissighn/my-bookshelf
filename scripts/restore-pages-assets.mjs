import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'

const origin = 'https://my-bookshelf-bxk.pages.dev/'
const assets = JSON.parse(await readFile(new URL('./pages-assets.json', import.meta.url), 'utf8'))

await Promise.all(Object.entries(assets).map(async ([asset, expected]) => {
  const file = join('public', asset)
  if (!/^(?:deco|icons)\/[a-z0-9-]+\.(?:png|webp)$/.test(asset)) throw new Error(`Unexpected Pages asset path: ${relative('.', file)}`)
  try {
    await readFile(file)
    return
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  const response = await fetch(new URL(asset, origin), { redirect: 'error', signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`Unable to restore ${asset} (${response.status})`)
  const image = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(image).digest('hex') !== expected) throw new Error(`Published asset has changed: ${asset}`)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, image, { flag: 'wx' })
}))
