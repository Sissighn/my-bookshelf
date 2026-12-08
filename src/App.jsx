import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Header from './components/Header'
import SearchBar from './components/SearchBar'
import FilterChips from './components/FilterChips'
import Shelf from './components/Shelf'
import BookDetail from './components/BookDetail'
import BookEditor from './components/BookEditor'
import DecoTray from './components/DecoTray'
import { buildFilters, filterBooks, parseGoodreadsCsv } from './lib/goodreads'
import { addGoodreadsBooks, exportBackup, moveShelfItem, readBackup, removeFromLibrary, saveArrangement, shelfItems } from './lib/library'
import { decorationAppearance } from './lib/decorations'
import useDecoTouch from './lib/useDecoTouch'
import useWebUpdate from './lib/useWebUpdate'
import { loadLegacyLibrary, loadLibrary, saveLibrary } from './lib/storage'
import { sampleBooks } from './data/sampleBooks'

const STORAGE_ERROR = 'This browser could not save your changes. Download a backup before closing the page.'
const localStorageAdapter = { load: loadLibrary, save: saveLibrary }

export default function App({ storage = localStorageAdapter, accountActions, accountError }) {
  const cloud = storage !== localStorageAdapter
  const [library, setLibrary] = useState(null)
  const currentLibrary = useRef(null)
  const initialLoad = useRef(null)
  const pendingSave = useRef(null)
  const [saving, setSaving] = useState(false)
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [editor, setEditor] = useState(null)
  const [error, setError] = useState(null)
  const [importStatus, setImportStatus] = useState(null)
  const [storageError, setStorageError] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [arranging, setArranging] = useState(false)
  const [movingId, setMovingId] = useState(null)
  const [showDeco, setShowDeco] = useState(false)
  const [pendingDeco, setPendingDeco] = useState(null)
  const [draggedDeco, setDraggedDeco] = useState(null)
  const inputRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    initialLoad.current ??= storage.load()
    initialLoad.current.then((stored) => {
      if (cancelled) return
      currentLibrary.current = stored
      setLibrary(stored)
      setReady(true)
    }).catch(() => {
      if (cancelled) return
      if (cloud) {
        setLoadError(true)
        return
      }
      const legacy = loadLegacyLibrary()
      currentLibrary.current = legacy
      setLibrary(legacy)
      setStorageError(STORAGE_ERROR)
      setReady(true)
    })
    return () => { cancelled = true }
  }, [cloud, loadAttempt, storage])

  const commit = useCallback((next) => {
    currentLibrary.current = next
    setLibrary(next)
    const write = storage.save(next)
    pendingSave.current = write
    setSaving(true)
    write.then(() => {
      if (currentLibrary.current === next) setStorageError(null)
    }).catch((error) => {
      if (currentLibrary.current !== next) return
      if (error?.name === 'ShelfConflictError') setStorageError(error.message)
      else if (cloud) setStorageError('Could not save your shelf to your account. Retry or download a backup.')
      else setStorageError(STORAGE_ERROR)
    }).finally(() => {
      if (pendingSave.current === write) setSaving(false)
    })
    return write
  }, [cloud, storage])

  const books = library?.books ?? sampleBooks
  const selected = books.find((book) => book.id === selectedId)
  useWebUpdate(ready && !saving && !storageError && !selected && !editor && !arranging && !isDragging)
  const arrangedItems = useMemo(() => shelfItems(library), [library])
  const movingIndex = arrangedItems.findIndex((item) => item.id === movingId)
  const movingItem = arrangedItems[movingIndex]
  const filters = useMemo(() => buildFilters(books), [books])
  const filter = filters.find((option) => option.id === activeFilter) ?? filters[0]
  const visible = useMemo(() => filterBooks(books, { query, filter }), [books, query, filter])
  const displayedItems = useMemo(() => {
    if (arranging) return arrangedItems
    return shelfItems(filter.id === 'all' && !query.trim() ? library : null, visible)
  }, [arrangedItems, arranging, filter.id, library, query, visible])
  const touch = useDecoTouch((source, target) => {
    if (source.id) arrangeItem(source.id, target.id ?? arrangedItems.at(-1)?.id, target.side)
    else placeDeco(source.decoration, target.id, target.side)
  })

  function clearSelection() {
    setQuery('')
    setActiveFilter('all')
    setMovingId(null)
    setSelectedId(null)
    setPendingDeco(null)
  }

  const importFile = useCallback(async (file) => {
    if (!file || !ready) return
    setError(null)
    setImportStatus(null)
    try {
      if (/\.json$/i.test(file.name) || file.type === 'application/json') {
        const backup = await readBackup(file)
        const previous = currentLibrary.current
        if (shelfItems(previous).length &&
          !window.confirm('Replace your current bookshelf with this backup?')) return
        commit(previous?.profile ? { ...backup, profile: previous.profile } : backup)
      } else {
        const { books: parsed } = await parseGoodreadsCsv(file)
        const previous = currentLibrary.current
        const next = addGoodreadsBooks(previous, parsed)
        if (next === previous) {
          setImportStatus('No new books to add. Your shelf is unchanged.')
          return
        }

        const added = next.books.length - (previous?.books.length ?? 0)
        commit(next)
        setImportStatus(added === 1
          ? 'Added 1 new book. Existing books kept their places and details.'
          : `Added ${added} new books. Existing books kept their places and details.`)
      }
      clearSelection()
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Could not read this backup as JSON.' : err.message)
    }
  }, [commit, ready])

  useEffect(() => {
    const over = (event) => {
      if (event.target instanceof Element && event.target.closest('dialog')) return
      if (event.dataTransfer?.types?.includes('Files') && !editor && !selected) {
        event.preventDefault()
        setIsDragging(true)
      }
    }
    const leave = (event) => {
      if (!event.relatedTarget) setIsDragging(false)
    }
    const drop = (event) => {
      if (!event.dataTransfer?.types?.includes('Files')) return
      setIsDragging(false)
      if (editor || selected || (event.target instanceof Element && event.target.closest('dialog'))) return
      event.preventDefault()
      importFile(event.dataTransfer.files[0])
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [editor, selected, importFile])

  function saveBook(book) {
    const existing = currentLibrary.current?.books ?? []
    const updated = editor.book
      ? existing.map((item) => item.id === book.id ? book : item)
      : [...existing, book]
    commit({ ...currentLibrary.current, books: updated })
    setEditor(null)
    setArranging(false)
    setShowDeco(false)
    clearSelection()
    setSelectedId(book.id)
  }

  function saveProfile(profile) {
    const current = currentLibrary.current
    return commit({ books: [], ...current, profile })
  }

  function removeBook() {
    if (!window.confirm(`Remove “${editor.book.title}” from your bookshelf?`)) return
    commit(removeFromLibrary(currentLibrary.current, editor.book.id))
    setEditor(null)
    setSelectedId(null)
  }

  function toggleBookFacing(id) {
    const current = currentLibrary.current
    const book = current?.books.find((item) => item.id === id)
    if (!book) return

    commit({
      ...current,
      books: current.books.map((item) => item.id === id ? { ...item, coverFacing: !item.coverFacing } : item),
    })
    setSelectedId(null)
  }

  function saveReadingDetails(id, details) {
    const current = currentLibrary.current
    const book = current?.books.find((item) => item.id === id)
    if (!book) return

    if (book.exclusiveShelf !== details.exclusiveShelf || book.myRating !== details.myRating) {
      commit({ ...current, books: current.books.map((item) => item.id === id ? { ...item, ...details } : item) })
    }
    setSelectedId(null)
  }

  function arrangeItem(sourceId, targetId, side) {
    const current = currentLibrary.current
    const existing = shelfItems(current)
    const ordered = moveShelfItem(existing, sourceId, targetId, side)
    if (ordered !== existing) commit(saveArrangement(current, ordered))
    setMovingId(sourceId)
  }

  function placeDeco(template, targetId = null, side = 'before') {
    const current = currentLibrary.current
    const items = shelfItems(current)
    const target = items.findIndex((item) => item.id === targetId)
    const decoration = { ...template, id: `deco-${crypto.randomUUID()}` }
    items.splice(target === -1 ? items.length : target + (side === 'after' ? 1 : 0), 0, { id: decoration.id, decoration })
    commit(saveArrangement(current, items))
    setPendingDeco(null)
    setDraggedDeco(null)
    setMovingId(decoration.id)
  }

  function removeDeco(id) {
    const current = currentLibrary.current
    if (!window.confirm('Remove this decoration from your shelf?')) return
    commit(saveArrangement(current, shelfItems(current).filter((item) => item.id !== id)))
    setMovingId(null)
  }

  function selectItem(item) {
    if (arranging) {
      if (pendingDeco) placeDeco(pendingDeco, item.id)
      else setMovingId(item.id)
    } else if (item.book) {
      setSelectedId(item.id)
    } else {
      clearSelection()
      setArranging(true)
      setShowDeco(true)
      setMovingId(item.id)
    }
  }

  function toggleArrangement() {
    clearSelection()
    setShowDeco(false)
    setArranging(!arranging)
  }

  function toggleDeco() {
    clearSelection()
    setDraggedDeco(null)
    setShowDeco(!showDeco)
    setArranging(true)
  }

  return (
    <div className="min-h-full pb-12 md:pb-24">
      <Header
        ready={ready}
        arranging={arranging}
        onArrange={arranging || arrangedItems.length > 1 ? toggleArrangement : undefined}
        showDeco={showDeco}
        onDeco={toggleDeco}
        onAdd={() => setEditor({ book: null })}
        onImport={() => inputRef.current?.click()}
        onExport={library ? () => exportBackup(library) : undefined}
        accountActions={accountActions}
        profile={library?.profile}
        onSaveProfile={saveProfile}
      />

      <input
        ref={inputRef}
        type="file"
        accept=".csv,.json,text/csv,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-label="Import CSV or backup"
        onChange={(event) => {
          importFile(event.target.files[0])
          event.target.value = ''
        }}
      />

      {(error || storageError || accountError) && (
        <p role="alert" className="mx-auto mb-5 max-w-lg px-6 text-center text-lg text-danger">
          {[error, storageError, accountError].filter(Boolean).join(' ')}
        </p>
      )}
      {cloud && storageError && (
        <button type="button" onClick={() => commit(currentLibrary.current)} className="mx-auto mb-4 block cursor-pointer underline">Retry save</button>
      )}

      {importStatus && <p role="status" className="mx-auto mb-5 max-w-lg px-6 text-center text-lg">{importStatus}</p>}

      {loadError && (
        <div className="text-center">
          <p role="alert" className="text-danger">Could not load your account’s bookshelf.</p>
          <button type="button" className="mt-2 cursor-pointer underline" onClick={() => {
            initialLoad.current = null
            setLoadError(false)
            setLoadAttempt((attempt) => attempt + 1)
          }}>Retry</button>
        </div>
      )}
      {!ready && !loadError && <p role="status" className="text-center">Loading your bookshelf…</p>}
      {ready && !library && !arranging && (
        <p className="mx-auto mb-3 max-w-lg px-6 text-center text-base text-ink-soft italic">
          This is a sample shelf. Add a book or import a library to start your own.
        </p>
      )}

      {ready && (arranging ? (
        <div className="px-4 text-center">
          {showDeco && (
            <DecoTray
              pending={pendingDeco}
              onPick={(item) => {
                setPendingDeco(item)
                setMovingId(null)
              }}
              onDrag={setDraggedDeco}
              touch={touch.bind}
              onPlaceAtEnd={() => placeDeco(pendingDeco)}
            />
          )}
          {!pendingDeco && <p className="text-base text-ink-soft">Drag to rearrange, or select an item and use the arrows.</p>}
          {movingItem && !pendingDeco && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              <button type="button" aria-label="Move left" className="arrange-control" disabled={movingIndex === 0}
                onClick={() => arrangeItem(movingId, arrangedItems[movingIndex - 1].id, 'before')}>←</button>
              <span aria-live="polite">
                {movingItem.book?.title ?? decorationAppearance(movingItem.decoration).label} · {movingIndex + 1} / {arrangedItems.length}
              </span>
              <button type="button" aria-label="Move right" className="arrange-control" disabled={movingIndex === arrangedItems.length - 1}
                onClick={() => arrangeItem(movingId, arrangedItems[movingIndex + 1].id, 'after')}>→</button>
              {movingItem.decoration && (
                <button type="button" className="label-caps cursor-pointer px-2 py-3 text-danger underline"
                  onClick={() => removeDeco(movingId)}>Remove deco</button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <SearchBar value={query} onChange={setQuery} />
          <FilterChips filters={filters} activeId={filter.id} onChange={setActiveFilter} />
          <p aria-live="polite" className="label-caps mt-3 px-4 text-center text-ink-soft md:mt-8 md:px-6">
            {visible.length} {visible.length === 1 ? 'Volume' : 'Volumes'}
          </p>
        </>
      ))}

      {ready && (
        <main className="mt-2">
          <Shelf
            items={displayedItems}
            onSelect={selectItem}
            movingId={movingId}
            onMove={arranging ? arrangeItem : undefined}
            draggedDeco={draggedDeco}
            onDropDeco={placeDeco}
            placementOpen={showDeco}
            touch={touch}
          />
        </main>
      )}

      {selected && !editor && (
        <BookDetail
          book={selected}
          onClose={() => setSelectedId(null)}
          onSaveReading={library ? (details) => saveReadingDetails(selected.id, details) : undefined}
          onEdit={library ? () => setEditor({ book: selected }) : undefined}
          onToggleFacing={library ? () => toggleBookFacing(selected.id) : undefined}
        />
      )}
      {editor && (
        <BookEditor
          book={editor.book}
          onClose={() => setEditor(null)}
          onSave={saveBook}
          onRemove={removeBook}
        />
      )}

      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-paper/85 backdrop-blur-sm">
          <div className="border border-dashed border-ink/30 px-16 py-12 text-center">
            <p className="text-3xl italic">Drop a Goodreads CSV or a shelf backup</p>
          </div>
        </div>
      )}
      {touch.drag && (
        <img
          aria-hidden="true"
          alt=""
          src={decorationAppearance(touch.drag.source.decoration).src}
          className="pointer-events-none fixed z-40 h-18 max-w-22 -translate-x-1/2 -translate-y-full object-contain drop-shadow-md"
          style={{ left: touch.drag.x, top: touch.drag.y - 9 }}
        />
      )}
    </div>
  )
}
