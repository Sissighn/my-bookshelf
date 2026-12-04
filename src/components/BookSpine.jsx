import { spineColor, spineSize, truncate } from "../lib/spine";
import useBookCover from "../lib/useBookCover";

const SPINE_CURVE =
  "linear-gradient(90deg, rgba(12,10,8,0.4) 0%, rgba(12,10,8,0.08) 14%, rgba(12,10,8,0) 40%, rgba(12,10,8,0) 62%, rgba(12,10,8,0.14) 86%, rgba(12,10,8,0.46) 100%)";

function positionHoverCard({ currentTarget }) {
  const card = currentTarget.querySelector('[data-book-hover-card]');
  if (!card?.offsetWidth) return;
  const { left, width } = currentTarget.getBoundingClientRect();
  const margin = card.offsetWidth / 2 + 8;
  const center = Math.min(Math.max(left + width / 2, margin), document.documentElement.clientWidth - margin);
  card.style.left = `${center - left}px`;
}

export default function BookSpine({
  book,
  onSelect,
  index,
  drag,
  moving,
  dropSide,
}) {
  const coverFacing = book.coverFacing === true;
  const { src, target, onError } = useBookCover(book, coverFacing ? "L" : "M", true);
  const size = spineSize(book);
  const color = spineColor(book.title + book.author);
  const width = coverFacing ? Math.round(size.height * 0.68) : size.width;

  const titleText = truncate(book.title, size.height > 230 ? 34 : 28);

  return (
    <div
      ref={target}
      data-shelf-item={book.id}
      data-book-facing={coverFacing ? "cover" : "spine"}
      onPointerEnter={positionHoverCard}
      onFocus={positionHoverCard}
      onDragOver={drag?.onDragOver}
      onDragLeave={drag?.onDragLeave}
      onDrop={drag?.onDrop}
      className="shelf-cell group relative flex shrink-0 items-end"
    >
      <button
        type="button"
        onClick={() => onSelect(book)}
        aria-label={`${book.title} by ${book.author}`}
        aria-pressed={drag ? moving : undefined}
        draggable={Boolean(drag)}
        onDragStart={drag?.onDragStart}
        onDragEnd={drag?.onDragEnd}
        style={{
          width: `calc(${width}px * var(--shelf-scale))`,
          height: `calc(${size.height}px * var(--shelf-scale))`,
          transform: `rotate(${coverFacing ? 0 : size.tilt}deg)`,
          backgroundColor: color.base,
          transitionDelay: `${Math.min(index, 40) * 8}ms`,
        }}
        className="relative block origin-bottom cursor-pointer overflow-hidden rounded-t-xs
                   shadow-[0_1px_2px_rgba(28,26,23,0.28),0_8px_14px_-8px_rgba(28,26,23,0.4)]
                   transition-[transform,box-shadow] duration-300 ease-out
                   hover:-translate-y-3 hover:rotate-0
                   hover:shadow-[0_2px_4px_rgba(28,26,23,0.3),0_18px_26px_-12px_rgba(28,26,23,0.5)]
                   [&[draggable=true]]:cursor-grab aria-pressed:-translate-y-3 aria-pressed:ring-2
                   aria-pressed:ring-ink aria-pressed:ring-offset-2
                   focus:outline-none focus-visible:-translate-y-3
                   focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2
                   focus-visible:ring-offset-paper"
      >
        <span
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, ${color.shade} 0%, ${color.base} 22%, ${color.base} 74%, ${color.shade} 100%)`,
          }}
        />

        {src && (
          <img
            key={src}
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            onError={onError}
            className={`absolute inset-0 h-full w-full animate-[fade-in_0.7s_ease-out_both]
              ${coverFacing ? "object-contain" : "object-cover object-[25%_center]"}`}
          />
        )}

        {!coverFacing && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 6%, rgba(0,0,0,0) 92%, rgba(0,0,0,0.28) 100%)",
              }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: SPINE_CURVE }}
            />
          </>
        )}

        {coverFacing && !src && (
          <span
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 py-4 text-center"
            style={{ color: color.ink }}
          >
            <span className="line-clamp-5 w-full text-base font-semibold leading-tight wrap-anywhere md:text-lg">{book.title}</span>
            <span className="label-caps line-clamp-2 w-full leading-snug wrap-anywhere">{book.author}</span>
          </span>
        )}

        {!coverFacing && !src && (
          <span
            className="absolute inset-0 flex items-center justify-center px-0.75 py-3
                       transition-opacity duration-700"
            style={{ color: color.ink }}
          >
            <span
              className="text-vertical rotate-180 truncate font-serif leading-none tracking-wide"
              style={{ fontSize: `max(9px, calc(${Math.max(10, Math.min(14, size.width * 0.3))}px * var(--shelf-scale)))` }}
            >
              {titleText}
            </span>
          </span>
        )}
      </button>

      {dropSide && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-3 bottom-3 z-10 w-0.5 bg-ink
            ${dropSide === "before" ? "-left-px" : "-right-px"}`}
        />
      )}
      {!drag && <HoverCard book={book} />}
    </div>
  );
}

function HoverCard({ book }) {
  const meta = [book.year, book.binding && book.binding.toLowerCase()].filter(
    Boolean,
  );
  const shelves = book.shelves.length ? book.shelves : [book.exclusiveShelf];

  return (
    <div
      data-book-hover-card
      aria-hidden="true"
      className="pointer-events-none absolute bottom-[calc(100%+18px)] left-1/2 z-20 hidden
                 w-56 -translate-x-1/2 translate-y-1 border border-ink/8 bg-paper/95
                 px-4 py-3 opacity-0 shadow-[0_12px_32px_-12px_rgba(28,26,23,0.35)]
                 backdrop-blur-sm transition-[opacity,transform] duration-200 ease-out
                 group-hover:translate-y-0 group-hover:opacity-100
                 group-focus-within:translate-y-0 group-focus-within:opacity-100 md:block"
    >
      <p className="font-serif text-[15px] leading-snug text-ink">
        {book.title}
      </p>
      <p className="label-caps mt-1.5 text-ink-soft">{book.author}</p>
      {meta.length > 0 && (
        <p className="label-caps mt-1 text-ink-faint">{meta.join(" · ")}</p>
      )}
      <p className="label-caps mt-1 text-ink-faint">
        {shelves.slice(0, 3).join(" / ")}
      </p>
    </div>
  );
}
