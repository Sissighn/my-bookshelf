import { prettifyShelf } from '../lib/goodreads'
import BookPreview from './BookPreview'
import Dialog from './Dialog'
import Stars from './Stars'

const readingStatuses = ['to-read', 'currently-reading', 'read']
const ratings = Array.from({ length: 11 }, (_, index) => index / 2)
const readingField = 'mt-1 block min-h-11 w-full rounded border border-ink/25 bg-field px-2 text-base text-ink'

function ReadingForm({ book, onSave }) {
  const statuses = readingStatuses.includes(book.exclusiveShelf) ? readingStatuses : [...readingStatuses, book.exclusiveShelf]
  const ratingOptions = ratings.includes(book.myRating) ? ratings : [...ratings, book.myRating].sort((a, b) => a - b)

  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSave({ exclusiveShelf: form.get('status'), myRating: Number(form.get('rating')) })
  }

  return (
    <form onSubmit={submit} className="mt-4 grid grid-cols-2 gap-3">
      <label className="min-w-0">
        <span className="label-caps text-ink-soft">Reading status</span>
        <select name="status" className={readingField} defaultValue={book.exclusiveShelf}>
          {statuses.map((status) => <option key={status} value={status}>{prettifyShelf(status)}</option>)}
        </select>
      </label>
      <label className="min-w-0">
        <span className="label-caps text-ink-soft">My rating</span>
        <select name="rating" className={readingField} defaultValue={book.myRating}>
          {ratingOptions.map((rating) => <option key={rating} value={rating}>{rating === 0 ? 'Not rated' : `${rating} / 5`}</option>)}
        </select>
      </label>
      <button type="submit" className="label-caps col-span-2 min-h-11 w-fit cursor-pointer rounded-full bg-ink px-4 text-paper">
        Save reading details
      </button>
    </form>
  )
}

export default function BookDetail({ book, onClose, onEdit, onToggleFacing, onSaveReading }) {
  const facts = [
    !onSaveReading && ['Shelf', prettifyShelf(book.exclusiveShelf)],
    book.year && ['Published', book.year],
    book.pages > 0 && ['Pages', String(book.pages)],
    book.binding && ['Format', book.binding],
    book.dateRead && ['Finished', book.dateRead.replaceAll('/', '.')],
    book.isbn && ['ISBN', book.isbn],
  ].filter(Boolean)

  return (
    <Dialog labelId="book-detail-title" onClose={onClose} className="w-4xl">
      <div className="grid items-start gap-4 p-4 sm:gap-x-7 sm:p-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0 px-2 md:col-start-2 md:row-start-1">
          <h2 id="book-detail-title" className="font-serif text-3xl leading-[1.1] font-light text-balance wrap-anywhere sm:text-4xl">
            {book.title}
          </h2>
          <p className="label-caps mt-2 text-ink-soft sm:mt-3">{book.author}</p>
          {onSaveReading ? <ReadingForm key={book.id} book={book} onSave={onSaveReading} /> : (
            <div className="mt-4">
              <p className="label-caps text-ink-soft">My rating</p>
              <div className="mt-1.5">
                {book.myRating > 0 ? <Stars rating={book.myRating} label="My rating" /> : (
                  <p className="text-lg text-ink-soft italic">Not rated</p>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="min-w-0 md:col-start-1 md:row-span-2 md:row-start-1 md:self-center">
          <BookPreview key={book.id} book={book} />
        </div>
        <div className="min-w-0 px-2 pb-2 md:col-start-2 md:row-start-2">
          {book.averageRating > 0 && (
            <div>
              <p className="label-caps text-ink-soft">Goodreads average</p>
              <p className="mt-1 text-xl">{book.averageRating.toFixed(2)}</p>
            </div>
          )}
          {facts.length > 0 && <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-ink/10 pt-3 sm:gap-y-3">
            {facts.map(([term, value]) => (
              <div key={term}>
                <dt className="label-caps text-ink-soft">{term}</dt>
                <dd className="mt-1 font-serif text-lg leading-snug wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>}

          {book.shelves.length > 0 && (
            <ul aria-label="Shelves" className="mt-4 flex flex-wrap gap-2">
              {book.shelves.map((shelf) => (
                <li key={shelf} className="label-caps rounded-full border border-ink/15 px-3 py-1.5 text-ink-soft">
                  {prettifyShelf(shelf)}
                </li>
              ))}
            </ul>
          )}

          {book.notes && <p className="mt-5 border-t border-ink/10 pt-4 text-lg wrap-anywhere whitespace-pre-wrap">{book.notes}</p>}

          {(onToggleFacing || onEdit) && (
            <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
              {onToggleFacing && (
                <button
                  type="button"
                  onClick={onToggleFacing}
                  className="label-caps min-h-9 cursor-pointer rounded-full border border-ink/25 px-3 py-2 hover:border-ink sm:px-4"
                >
                  {book.coverFacing ? 'Show spine on shelf' : 'Show cover on shelf'}
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="label-caps min-h-9 cursor-pointer rounded-full border border-ink/25 px-3 py-2 hover:border-ink sm:px-4"
                >
                  Edit book
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}
