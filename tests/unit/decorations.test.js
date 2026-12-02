import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { customHeights, decorationAppearance, decoCatalog, parseDecoration } from '../../src/lib/decorations.js'

test('every catalog choice has a shipped WebP, size and category', async () => {
  for (const [type, item] of Object.entries(decoCatalog)) {
    const image = await readFile(new URL(`../../public${item.src}`, import.meta.url))
    expect(image.subarray(8, 12).toString()).toBe('WEBP')
    expect(item.height).toBeGreaterThan(0)
    expect(['lamps', 'candles', 'figurines', 'objects']).toContain(item.category)
    expect(decorationAppearance({ type })).toBe(item)
  }
})

test('only keeps supported uploaded decoration images and metadata', () => {
  const item = { id: 'custom-1', type: 'custom', label: '  Family photo  ', size: 'small', image: 'data:image/png;base64,eA==' }
  const parsed = parseDecoration(item)
  expect(parsed).toEqual({ ...item, label: 'Family photo' })
  expect(decorationAppearance(parsed)).toMatchObject({ height: customHeights.small, label: 'Family photo', src: item.image })
  expect(parseDecoration({ ...item, size: 'giant' })).toBeNull()
  expect(parseDecoration({ ...item, label: ' ' })).toBeNull()
  expect(parseDecoration({ ...item, image: 'data:image/svg+xml;base64,eA==' })).toBeNull()
  expect(parseDecoration({ ...item, image: `data:image/png;base64,${'a'.repeat(1600001)}` })).toBeNull()
  expect(parseDecoration({ id: 'preset', type: 'lamp', image: item.image })).toEqual({ id: 'preset', type: 'lamp' })
  expect(parseDecoration({ id: 'preset', type: 'constructor' })).toBeNull()
})
