import { useEffect, useMemo, useState } from 'react'
import { coverUrls, findCover } from './bookCover'
import { catalogCoverUrl } from './coverCatalog'

export default function useBookCover(book, size) {
  const urls = useMemo(() => {
    if (book.coverImage) return []
    const urls = coverUrls(book.isbn, book.alternateIsbn, size)
    if (!book.coverId) return urls
    const sizes = size === 'L' ? ['L', 'M'] : [size]
    return [...sizes.map((value) => catalogCoverUrl(book.coverId, value)), ...urls]
  }, [book, size])
  const [cover, setCover] = useState(null)

  useEffect(() => {
    if (!urls.length) return
    const controller = new AbortController()
    findCover(urls, controller.signal).then((src) => {
      if (!controller.signal.aborted) setCover({ urls, src })
    })
    return () => controller.abort()
  }, [urls])

  if (book.coverImage) return book.coverImage
  if (!urls.length) return null
  return cover?.urls === urls ? cover.src : undefined
}
