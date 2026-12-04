import { useEffect, useState } from 'react'

const BUTTON = 'label-caps cursor-pointer rounded-full border border-ink/25 px-2.5 py-1.5 tracking-wider hover:border-ink focus-visible:outline focus-visible:outline-offset-2 md:px-4 md:py-2.5 md:tracking-[0.22em]'
const DARK_PREFERENCE = '(prefers-color-scheme: dark)'

export function ThemeSwitch() {
  const root = document.documentElement
  const [theme, setTheme] = useState(root.dataset.theme)
  const [systemDark, setSystemDark] = useState(() => matchMedia(DARK_PREFERENCE).matches)
  const dark = theme ? theme === 'dark' : systemDark

  useEffect(() => {
    const preference = matchMedia(DARK_PREFERENCE)
    const update = (event) => setSystemDark(event.matches)
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  function toggle() {
    const next = dark ? 'light' : 'dark'
    root.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem('my-bookshelf:theme', next)
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      className={`${BUTTON} absolute top-1 right-3 min-h-9 border-transparent text-ink-soft
        hover:text-ink aria-pressed:bg-paper-dim md:top-5 md:right-8 md:min-h-11`}
    >
      Dark mode
    </button>
  )
}

export default function Header({ count, ready, arranging, onArrange, showDeco, onDeco, onAdd, onImport, onExport, accountControls }) {
  const [showMore, setShowMore] = useState(false)

  return (
    <header className="relative px-3 pt-11 pb-4 text-center md:px-6 md:pt-24 md:pb-9">
      <ThemeSwitch />
      {accountControls}
      <h1 className="font-serif text-[2.5rem] leading-none font-light italic md:text-7xl">
        My bookshelf
      </h1>
      {ready && (
        <>
          <p className="label-caps mt-2 text-ink-soft md:mt-5">{count} {count === 1 ? 'Volume' : 'Volumes'}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5 md:mt-7 md:gap-2.5">
            <button type="button" onClick={onAdd} className={`${BUTTON} min-h-9 bg-ink text-paper md:min-h-0`}>Add book</button>
            <button type="button" onClick={onDeco} aria-expanded={showDeco} aria-controls="deco-tray"
              className={`${BUTTON} min-h-9 aria-expanded:bg-paper-dim md:min-h-0`}>Deco</button>
            {onArrange && (
              <button type="button" onClick={onArrange} aria-pressed={arranging} className={`${BUTTON} min-h-9 aria-pressed:bg-paper-dim md:min-h-0`}>
                {arranging ? 'Done arranging' : 'Arrange shelf'}
              </button>
            )}
            <button type="button" onClick={() => setShowMore(!showMore)} aria-expanded={showMore} aria-controls="shelf-more-actions"
              className={`${BUTTON} min-h-9 aria-expanded:bg-paper-dim md:hidden`}>More</button>
            <div id="shelf-more-actions" className={`${showMore ? 'flex' : 'hidden'} w-full flex-wrap justify-center gap-1.5 md:contents`}>
              <button type="button" onClick={() => { setShowMore(false); onImport() }} className={`${BUTTON} min-h-9 md:min-h-0`}>
                Import CSV or backup
              </button>
              {onExport && <button type="button" onClick={() => { setShowMore(false); onExport() }} className={`${BUTTON} min-h-9 md:min-h-0`}>
                Download backup
              </button>}
            </div>
          </div>
        </>
      )}
    </header>
  )
}
