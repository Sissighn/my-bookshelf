import { decorationAppearance } from '../lib/decorations'

export default function ShelfDecoration({ decoration, onSelect, drag, moving, dropSide, touch }) {
  const { label, src, height, foot } = decorationAppearance(decoration)
  return (
    <div
      data-shelf-item={decoration.id}
      onDragOver={drag?.onDragOver}
      onDragLeave={drag?.onDragLeave}
      onDrop={drag?.onDrop}
      className="shelf-cell relative flex shrink-0 items-end px-1 md:px-1.5"
    >
      <button
        type="button"
        {...touch}
        aria-label={label}
        title={label}
        aria-pressed={drag ? moving : undefined}
        draggable={Boolean(drag)}
        onClick={onSelect}
        onDragStart={drag?.onDragStart}
        onDragEnd={drag?.onDragEnd}
        style={{ '--deco-height': `${height}px`, '--deco-foot': foot }}
        className="shelf-decoration relative block cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-offset-2
                   aria-pressed:outline aria-pressed:outline-offset-2 [&[draggable=true]]:cursor-grab [&[draggable=true]]:touch-none"
      >
        <img src={src} alt="" draggable={false} decoding="async" />
      </button>
      {dropSide && <span aria-hidden="true" className={`pointer-events-none absolute inset-y-2 z-10 w-0.5 bg-ink
        ${dropSide === 'before' ? 'left-0' : 'right-0'}`} />}
    </div>
  )
}
