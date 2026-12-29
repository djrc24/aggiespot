import { Building2, CircleParking, Search, SquareParking, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { searchCampus, type SearchResult } from '@/store/queries'

const ICONS = { place: Building2, lot: CircleParking, space: SquareParking }

interface SearchBoxProps {
  initial: string
  onPick(result: SearchResult): void
  /** Present when there is a destination to clear. */
  onClear?: () => void
}

/** One box for buildings, lots and space numbers. */
export function SearchBox({ initial, onPick, onClear }: SearchBoxProps) {
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [text, setText] = useState(initial)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const results = open ? searchCampus(text) : []
  const showing = open && text.trim() !== ''

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [open])

  const pick = (result: SearchResult | undefined) => {
    if (!result) return
    setOpen(false)
    onPick(result)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (results.length) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
    } else if (e.key === 'Enter') pick(results[active])
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div
      ref={box}
      className="relative scroll-mt-18"
      // Phones drop focus with nowhere to go when a result is tapped or the keyboard is
      // put away. Closing then would remove the result before the tap lands on it.
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <Search className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted" aria-hidden />
      <input
        type="text"
        role="combobox"
        aria-label="Where are you headed?"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing && results[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Where are you headed?"
        value={text}
        onFocus={(e) => {
          e.target.select()
          // On phones, move up so the results aren't behind the keyboard.
          if (window.innerWidth < 768) box.current?.scrollIntoView({ block: 'start' })
        }}
        onChange={(e) => { setText(e.target.value); setActive(0); setOpen(true) }}
        onKeyDown={onKeyDown}
        className="h-12 w-full rounded-lg border border-[#a9b5c1] bg-white pt-0.5 pr-11 pl-11 text-[17px] font-medium text-ink placeholder:font-normal placeholder:text-muted"
      />
      {(onClear || text) && (
        <button
          type="button"
          aria-label={onClear ? 'Clear destination' : 'Clear search'}
          onClick={() => { setText(''); setOpen(false); onClear?.() }}
          className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-md text-muted hover:bg-ground hover:text-ink"
        >
          <X className="size-5" aria-hidden />
        </button>
      )}
      {showing && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-lg border border-line bg-white shadow-[0_10px_30px_rgb(10_37_64/0.2)]">
          {results.length === 0 && (
            <p className="px-4 py-3 text-[15px] leading-relaxed text-body">Nothing matches “{text.trim()}”. Try a building, a lot number, or a space like 22-014.</p>
          )}
          <ul id={listId} role="listbox" aria-label="Search results">
            {results.map((result, i) => {
              const Icon = ICONS[result.kind]
              return (
                <li
                  key={`${result.kind}-${result.label}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // Keeps the cursor in the box.
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                  onClick={() => pick(result)}
                  className="flex cursor-pointer items-center gap-3 px-4 py-2.5 aria-selected:bg-ground"
                >
                  <Icon className="size-5 shrink-0 text-aggie" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-base leading-snug font-semibold text-ink">{result.label}</span>
                    <span className="block truncate text-sm text-muted">{result.detail}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
