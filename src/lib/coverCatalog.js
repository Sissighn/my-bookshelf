export function catalogCoverUrl(coverId, size = 'M') {
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg?default=false`
}

export async function searchCoverCatalog(title, author, signal) {
  const params = new URLSearchParams({ title, fields: 'key,title,author_name,cover_i', limit: '8' })
  if (author) params.set('author', author)
  const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal })
  if (!response.ok) throw new Error('Open Library is unavailable.')
  const { docs } = await response.json()
  return docs.filter((book) => Number.isSafeInteger(book.cover_i) && book.cover_i > 0)
}

export async function resizeCover(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 640 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d', { alpha: false })
    context.fillStyle = '#f2f0eb'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.86)
  } finally {
    URL.revokeObjectURL(url)
  }
}
