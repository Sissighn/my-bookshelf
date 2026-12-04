export default function FilterChips({ filters, activeId, onChange }) {
  return (
    <nav
      aria-label="Filter by shelf"
      className="shelf-scroll mt-3 flex snap-x gap-1.5 overflow-x-auto px-4 pb-1
                 md:mt-8 md:flex-wrap md:justify-center md:gap-3 md:overflow-visible md:px-6"
    >
      {filters.map((filter) => {
        const isActive = filter.id === activeId
        return (
          <button
            key={filter.id}
            type="button"
            onClick={() => onChange(filter.id)}
            aria-pressed={isActive}
            title={`${filter.count} ${filter.count === 1 ? 'book' : 'books'}`}
            className={`label-caps shrink-0 snap-start cursor-pointer rounded-full border
                        min-h-9 px-3 py-1 tracking-wider whitespace-nowrap transition-colors duration-200
                        md:min-h-0 md:px-5 md:py-2.5 md:tracking-[0.22em]
                        focus:outline-none focus-visible:ring-2 focus-visible:ring-ink
                        focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                          isActive
                            ? 'border-ink bg-ink text-paper'
                            : 'border-ink/18 text-ink-soft hover:border-ink/45 hover:text-ink'
                        }`}
          >
            {filter.label}
          </button>
        )
      })}
    </nav>
  )
}
