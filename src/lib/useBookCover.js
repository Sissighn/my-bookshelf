import { useEffect, useRef, useState } from 'react'
import { coverUrls, findCover } from './bookCover'
import { catalogCoverUrl, findCatalogCover } from './coverCatalog'

const loadedCovers = new Map()
const watched = new Map()
let observer

function watchCover(element, callback) {
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) watched.get(entry.target)?.(entry.isIntersecting)
  }, { rootMargin: '220px 0px' })
  watched.set(element, callback)
  observer.observe(element)
  return () => {
    watched.delete(element)
    observer.unobserve(element)
  }
}

function catalogUrls(id, size) {
  if (!id) return []
  return (size === 'L' ? ['L', 'M'] : [size]).map((value) => catalogCoverUrl(id, value))
}

export default function useBookCover(book, size, lazy = false) {
  const { author, coverId, coverImage, title, isbn, alternateIsbn } = book
  const target = useRef(null)
  const [near, setNear] = useState(!lazy || typeof IntersectionObserver === 'undefined')
  const [result, setResult] = useState(null)
  const [broken, setBroken] = useState(null)
  const [retry, setRetry] = useState(0)
  const key = JSON.stringify([title, author, isbn, alternateIsbn, coverId, size])
  const failed = broken?.key === key ? broken.urls : []
  const resolved = result?.key === key && result.retry === retry

  useEffect(() => {
    if (lazy && !coverImage && target.current && typeof IntersectionObserver !== 'undefined') {
      return watchCover(target.current, setNear)
    }
  }, [lazy, coverImage])

  useEffect(() => {
    if (coverImage || resolved || !near) return
    const exclusions = broken?.key === key ? broken.urls : []
    const cached = loadedCovers.get(key)
    if (cached && !exclusions.includes(cached)) {
      setResult({ key, retry, src: cached })
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    async function resolveCover() {
      const candidates = [...catalogUrls(coverId, size), ...coverUrls(isbn, alternateIsbn, size)]
      let src = await findCover(candidates.filter((url) => !exclusions.includes(url)), signal)
      if (!src && !signal.aborted) {
        const catalogId = await findCatalogCover(title, author, signal).catch(() => null)
        src = await findCover(catalogUrls(catalogId, size).filter((url) => !candidates.includes(url) && !exclusions.includes(url)), signal)
      }
      if (signal.aborted) return
      if (src) {
        loadedCovers.set(key, src)
        if (loadedCovers.size > 400) loadedCovers.delete(loadedCovers.keys().next().value)
      }
      setResult({ key, retry, src })
    }
    resolveCover()
    return () => controller.abort()
  }, [alternateIsbn, author, broken, coverId, coverImage, isbn, key, near, resolved, retry, size, title])

  useEffect(() => {
    if (!near || coverImage || !resolved || result.src) return
    const retryCover = () => setRetry((count) => count + 1)
    window.addEventListener('online', retryCover)
    return () => window.removeEventListener('online', retryCover)
  }, [near, coverImage, resolved, result])

  const src = coverImage || (resolved ? result.src : undefined)
  function onError() {
    if (!src) return
    if (loadedCovers.get(key) === src) loadedCovers.delete(key)
    setBroken({ key, urls: [...failed, src] })
    if (!coverImage) setRetry((count) => count + 1)
  }

  return { src: failed.includes(src) ? null : src, target, onError }
}
