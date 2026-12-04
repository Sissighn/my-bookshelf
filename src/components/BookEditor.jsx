import { useEffect, useRef, useState } from 'react'
import { catalogCoverUrl, resizeCover, searchCoverCatalog } from '../lib/coverCatalog'
import Dialog from './Dialog'

const FIELD = 'block w-full border border-ink/20 bg-field px-3 py-2 text-lg leading-tight'
const CONTROL = 'label-caps cursor-pointer rounded-full border border-ink/25 px-4 py-2 hover:border-ink disabled:cursor-default disabled:opacity-50'

function Field({ label, name, className = '', ...props }) {
  return (
    <label className={className}>
      <span className="label-caps mb-1 block text-ink-soft">{label}</span>
      <input className={FIELD} name={name} {...props} />
    </label>
  )
}

export default function BookEditor({ book, onClose, onSave, onRemove }) {
  const formRef = useRef(null)
  const search = useRef(null)
  const [coverImage, setCoverImage] = useState(book?.coverImage || '')
  const [coverId, setCoverId] = useState(book?.coverId || null)
  const [results, setResults] = useState([])
  const [searchStatus, setSearchStatus] = useState('')
  const [coverError, setCoverError] = useState('')
  const [loadingImage, setLoadingImage] = useState(false)

  useEffect(() => () => search.current?.abort(), [])

  async function findCovers() {
    const fields = new FormData(formRef.current)
    const title = fields.get('title').trim()
    const author = fields.get('author').trim()
    if (!title) {
      formRef.current.elements.title.reportValidity()
      return
    }

    search.current?.abort()
    const controller = new AbortController()
    search.current = controller
    setResults([])
    setSearchStatus('Searching Open Library…')
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
      const matches = await searchCoverCatalog(title, author, signal)
      if (controller.signal.aborted) return
      setResults(matches)
      setSearchStatus(matches.length ? 'Choose a cover below.' : 'No covers found for this search.')
    } catch {
      if (!controller.signal.aborted) setSearchStatus('Open Library is unavailable. You can upload a cover.')
    }
  }

  async function uploadCover(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    setLoadingImage(true)
    setCoverError('')
    try {
      setCoverImage(await resizeCover(file))
      setCoverId(null)
    } catch {
      setCoverError('Could not open that image. Try a JPG, PNG or WebP file.')
    } finally {
      setLoadingImage(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    if (loadingImage) return
    const fields = new FormData(event.currentTarget)
    const title = fields.get('title').trim()
    if (!title) {
      setCoverError('Enter a book title.')
      return
    }
    const isbn = fields.get('isbn').replace(/[\s-]/g, '').toUpperCase()
    onSave({
      ...book,
      id: book?.id ?? crypto.randomUUID(),
      title,
      author: fields.get('author').trim() || 'Unknown',
      isbn,
      alternateIsbn: book?.isbn === isbn ? book.alternateIsbn : '',
      pages: Number(fields.get('pages')),
      myRating: Number(fields.get('myRating')),
      averageRating: book?.averageRating ?? 0,
      exclusiveShelf: fields.get('exclusiveShelf'),
      shelves: [...new Set(fields.get('shelves').split(',').map((shelf) => shelf.trim()).filter(Boolean))],
      year: fields.get('year').trim(),
      binding: fields.get('binding').trim(),
      dateRead: fields.get('dateRead').trim(),
      notes: fields.get('notes').trim(),
      coverImage,
      coverId,
    })
  }

  const preview = coverImage || (coverId && catalogCoverUrl(coverId))
  const shelf = book?.exclusiveShelf || 'to-read'

  return (
    <Dialog labelId="editor-title" onClose={onClose} className="w-xl p-6 sm:p-9">
      <h2 id="editor-title" className="mb-6 text-4xl">{book ? 'Edit book' : 'Add a book'}</h2>
      <form ref={formRef} onSubmit={submit} className="grid grid-cols-2 gap-x-4 gap-y-4">
        <Field label="Title" name="title" defaultValue={book?.title} required className="col-span-2" />
        <Field label="Author" name="author" defaultValue={book?.author} className="col-span-2" />
        <Field label="ISBN" name="isbn" defaultValue={book?.isbn} />
        <Field label="Pages" name="pages" type="number" min="0" defaultValue={book?.pages || ''} />
        <label>
          <span className="label-caps mb-1 block text-ink-soft">Reading status</span>
          <select name="exclusiveShelf" defaultValue={shelf} className={FIELD}>
            <option value="to-read">To read</option>
            <option value="currently-reading">Currently reading</option>
            <option value="read">Read</option>
            {!['to-read', 'currently-reading', 'read'].includes(shelf) && <option value={shelf}>{shelf}</option>}
          </select>
        </label>
        <Field label="My rating (0–5)" name="myRating" type="number" min="0" max="5" step="any" defaultValue={book?.myRating || ''} />
        <Field label="Year" name="year" defaultValue={book?.year} />
        <Field label="Format" name="binding" defaultValue={book?.binding} />
        <Field label="Date read" name="dateRead" placeholder="YYYY/MM/DD" defaultValue={book?.dateRead} />
        <Field label="Shelves (comma-separated)" name="shelves" defaultValue={book?.shelves.join(', ')} />
        <label className="col-span-2">
          <span className="label-caps mb-1 block text-ink-soft">Notes</span>
          <textarea name="notes" rows="3" className={FIELD} defaultValue={book?.notes} />
        </label>
        <fieldset className="col-span-2 border-t border-ink/15 pt-3">
          <legend className="label-caps pr-2 text-ink-soft">Cover</legend>
          {preview && <img src={preview} alt="Selected cover" className="mb-3 h-24 max-w-full object-contain" />}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={findCovers} className={CONTROL}>Find cover</button>
            <label className={`${CONTROL} focus-within:outline`}>
              {loadingImage ? 'Reading image…' : 'Upload cover'}
              <input type="file" accept="image/*" className="sr-only" onChange={uploadCover} disabled={loadingImage} />
            </label>
            {preview && (
              <button type="button" className={CONTROL} disabled={loadingImage} onClick={() => {
                setCoverImage('')
                setCoverId(null)
              }}>Reset cover</button>
            )}
          </div>
          {searchStatus && <p role="status" className="mt-2 text-base">{searchStatus}</p>}
          {results.length > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {results.map((result) => (
                <button
                  key={result.key}
                  type="button"
                  disabled={loadingImage}
                  aria-pressed={coverId === result.cover_i}
                  onClick={() => {
                    setCoverImage('')
                    setCoverId(result.cover_i)
                    setCoverError('')
                  }}
                  className="cursor-pointer border border-ink/15 p-2 leading-tight hover:border-ink/60 aria-pressed:border-ink"
                >
                  <img src={catalogCoverUrl(result.cover_i)} alt="" className="mx-auto mb-1 h-22 max-w-full object-contain" />
                  <span className="block text-base">{result.title}</span>
                  {result.author_name?.[0] && <span className="block text-sm text-ink-soft">{result.author_name[0]}</span>}
                </button>
              ))}
            </div>
          )}
        </fieldset>
        {coverError && <p role="alert" className="col-span-2 text-danger">{coverError}</p>}
        <div className="col-span-2 mt-2 flex flex-wrap items-center justify-between gap-3">
          <button type="submit" disabled={loadingImage} className={`${CONTROL} bg-ink text-paper`}>Save book</button>
          {book && <button type="button" onClick={onRemove} className="label-caps cursor-pointer text-danger underline">Remove book</button>}
        </div>
      </form>
    </Dialog>
  )
}
