import { useState } from 'react'
import { MapPin, X } from 'lucide-react'
import { useLocationOptions } from '../lib/api'
import { cx } from '../lib/util'
import { Input } from './ui'

// Several picks are sent as one string; a candidate matching any of them is shown.
export const LOC_SEP = '|'

/** Type-ahead over standard "City, State, Country" names, the way LinkedIn lists locations. */
export default function LocationFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(''); const [open, setOpen] = useState(false); const [at, setAt] = useState(0)
  const opts = useLocationOptions()
  const picked = value ? value.split(LOC_SEP) : []
  const t = text.trim().toLowerCase()
  // names that start with what was typed come before names that only contain it
  const rank = (l: string) => (l.startsWith(t) ? 0 : l.split(/[\s,]+/).some((w) => w.startsWith(t)) ? 1 : 2)
  const list = (opts.data ?? [])
    .filter((o) => o.label.toLowerCase().includes(t) && !picked.includes(o.label))
    .sort((a, b) => (t ? rank(a.label.toLowerCase()) - rank(b.label.toLowerCase()) : 0) || b.n - a.n)
    .slice(0, 8)
  const add = (l: string) => { onChange([...picked, l].join(LOC_SEP)); setText(''); setAt(0); setOpen(false) }
  const remove = (l: string) => onChange(picked.filter((x) => x !== l).join(LOC_SEP))

  return (
    <>
      <div className="relative w-64">
        <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input className="h-10 pl-9" placeholder={picked.length ? 'Add location' : 'Location'} role="combobox" aria-expanded={open} aria-label="Location" value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); setAt(0) }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt((i) => Math.min(i + 1, list.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)) }
            else if (e.key === 'Enter' && open && list[at]) { e.preventDefault(); add(list[at].label) }
            else if (e.key === 'Escape') setOpen(false)
            else if (e.key === 'Backspace' && !text && picked.length) remove(picked[picked.length - 1])
          }} />
        {open && (
          <div role="listbox" className="absolute left-0 top-full z-20 mt-1 max-h-80 w-96 overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-2xl scroll-thin">
            {opts.isLoading && <div className="px-3 py-2 text-sm text-slate-500">Loading locations…</div>}
            {!opts.isLoading && !list.length && <div className="px-3 py-2 text-sm text-slate-500">No matching location</div>}
            {list.map((o, i) => (
              // mousedown, not click: the input's blur would close the list first
              <button key={o.label} type="button" role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); add(o.label) }} onMouseEnter={() => setAt(i)}
                className={cx('flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-slate-700', i === at && 'bg-brand-50 text-brand-700')}>
                <span className="truncate">{o.label}</span><span className="shrink-0 text-xs text-slate-400">{o.n.toLocaleString()}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {picked.map((l) => (
        <span key={l} className="inline-flex h-8 max-w-72 items-center gap-1.5 rounded-lg bg-brand-600 pl-3 pr-1.5 text-[13px] font-medium text-white">
          <span className="truncate">{l}</span>
          <button onClick={() => remove(l)} title="Remove location" className="rounded p-1 hover:bg-white/20"><X className="h-3 w-3" /></button>
        </span>
      ))}
    </>
  )
}
