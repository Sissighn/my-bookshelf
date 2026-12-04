import { checkedImageFile, DECO_IMAGE_TYPES, isEmbeddedImage, MAX_EMBEDDED_IMAGE_LENGTH } from './imageFiles'

const asset = (name) => `${import.meta.env?.BASE_URL ?? '/'}deco/${name}.webp`

export const decoCatalog = {
  lamp: { label: 'Tiffany lamp', category: 'lamps', src: asset('tiffany-lamp'), height: 312, foot: '40%' },
  fawn: { label: 'Ceramic fawn', category: 'figurines', src: asset('ceramic-fawn'), height: 108, foot: '77%' },
  candle: { label: 'Amber candle', category: 'candles', src: asset('amber-candle'), height: 123, foot: '88%' },
  'mauve-tiffany-lamp': { label: 'Mauve Tiffany lamp', category: 'lamps', src: asset('mauve-tiffany-lamp'), height: 312, foot: '45%' },
  'sculptural-lamp': { label: 'Sculptural lamp', category: 'lamps', src: asset('sculptural-lamp'), height: 308, foot: '34%' },
  'dragonfly-lamp': { label: 'Dragonfly lamp', category: 'lamps', src: asset('dragonfly-lamp'), height: 311, foot: '46%' },
  'cinnamon-vanilla-candle': { label: 'Cinnamon vanilla candle', category: 'candles', src: asset('cinnamon-vanilla-candle'), height: 114, foot: '86%' },
  'ceramic-swan': { label: 'Ceramic swan', category: 'figurines', src: asset('ceramic-swan'), height: 122, foot: '58%' },
  'coffee-whiskey-candle': { label: 'Coffee & whiskey candle', category: 'candles', src: asset('coffee-whiskey-candle'), height: 115, foot: '91%' },
  'brass-alarm-clock': { label: 'Brass alarm clock', category: 'objects', src: asset('brass-alarm-clock'), height: 151, foot: '63%' },
  'brass-candlestick': { label: 'Brass candlestick', category: 'candles', src: asset('brass-candlestick'), height: 181, foot: '70%' },
  'palo-santo-diffuser': { label: 'Palo Santo diffuser', category: 'objects', src: asset('palo-santo-diffuser'), height: 201, foot: '73%' },
  'ambre-candle': { label: 'Ambre candle', category: 'candles', src: asset('ambre-candle'), height: 106, foot: '79%' },
  'rose-candle': { label: 'Rose candle', category: 'candles', src: asset('rose-candle'), height: 120, foot: '88%' },
  'corinthian-column': { label: 'Corinthian column', category: 'figurines', src: asset('corinthian-column'), height: 241, foot: '91%' },
  'winged-victory': { label: 'Winged Victory', category: 'figurines', src: asset('winged-victory'), height: 214, foot: '64%' },
  'brass-candelabra': { label: 'Brass candelabra', category: 'candles', src: asset('brass-candelabra'), height: 239, foot: '49%' },
  'antique-hourglass': { label: 'Antique hourglass', category: 'objects', src: asset('antique-hourglass'), height: 171, foot: '85%' },
  'pearl-jewelry-box': { label: 'Pearl jewelry box', category: 'objects', src: asset('pearl-jewelry-box'), height: 101, foot: '75%' },
  'ballerina-music-box': { label: 'Ballerina music box', category: 'figurines', src: asset('ballerina-music-box'), height: 182, foot: '80%' },
  'white-flower-vase': { label: 'White flower vase', category: 'objects', src: asset('white-flower-vase'), height: 214, foot: '38%' },
}

export const customHeights = { small: 110, medium: 202, large: 312 }

export function decorationAppearance(decoration) {
  return decoration.type === 'custom'
    ? { label: decoration.label, src: decoration.image, height: customHeights[decoration.size], foot: '64%' }
    : decoCatalog[decoration.type]
}

export function parseDecoration(decoration) {
  if (!decoration || typeof decoration.id !== 'string' || !decoration.id) return null
  if (Object.hasOwn(decoCatalog, decoration.type)) return { id: decoration.id, type: decoration.type }
  if (decoration.type !== 'custom' || typeof decoration.label !== 'string' || !decoration.label.trim() ||
      !Object.hasOwn(customHeights, decoration.size) || !isEmbeddedImage(decoration.image, DECO_IMAGE_TYPES)) return null

  const { id, type, image, size } = decoration
  return { id, type, image, size, label: decoration.label.trim().slice(0, 80) }
}

export async function prepareDecorationImage(file) {
  const url = URL.createObjectURL(await checkedImageFile(file, DECO_IMAGE_TYPES))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    const width = canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0, width, height)
    const { data } = context.getImageData(0, 0, width, height)
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    let transparent = false

    for (let pixel = 0; pixel < width * height; pixel++) {
      const alpha = data[pixel * 4 + 3]
      if (alpha < 16) {
        transparent = true
        continue
      }
      const x = pixel % width
      const y = Math.floor(pixel / width)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }

    if (!transparent || right < left) throw new Error('Choose a PNG or WebP with a transparent background.')

    const trimmed = document.createElement('canvas')
    trimmed.width = right - left + 1
    trimmed.height = bottom - top + 1
    trimmed.getContext('2d').drawImage(canvas, left, top, trimmed.width, trimmed.height, 0, 0, trimmed.width, trimmed.height)
    const output = trimmed.toDataURL('image/webp', 0.9)
    if (output.length > MAX_EMBEDDED_IMAGE_LENGTH) throw new Error('Choose a smaller decoration image.')
    return output
  } finally {
    URL.revokeObjectURL(url)
  }
}
