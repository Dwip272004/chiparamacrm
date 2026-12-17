import { useState } from 'react'
import { StickyNote, X } from 'lucide-react'
import type { NoteHit } from '../lib/types'
import { ago, cx } from '../lib/util'
import { Input } from './ui'

export type NoteMode = '' | 'with' | 'without'

/** "has notes" picker plus a box that searches inside them */
export function NoteFilter({ mode, text, onMode, onText }: { mode: NoteMode; text: string; onMode: (m: NoteMode) => void; onText: (t: string) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <select value={mode} aria-label="Notes" onChange={(e) => { onMode(e.target.value as NoteMode); if (e.target.value === 'without') onText('') }}
        className={cx('h-8 rounded-lg border py-0 pl-3 pr-7 text-[13px] font-medium', mode ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600')}>
        <option value="">Notes: any</option><option value="with">Notes: has</option><option value="without">Notes: none</option>
      </select>
      <div className="relative w-56"><StickyNote className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
        <Input className={cx('!h-8 pl-8 pr-7 text-[13px]', text && '!border-brand-300')} placeholder="Search inside notes" aria-label="Search inside notes" title="Every word must appear in the same note" value={text}
          onChange={(e) => { onText(e.target.value); if (mode === 'without') onMode('') }} />
        {text && <button onClick={() => onText('')} title="Clear note search" className="absolute right-1.5 top-1.5 rounded p-0.5 text-slate-400 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>}
      </div>
    </div>
  )
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>
  return <>{text.split(new RegExp(`(${words.map(escape).join('|')})`, 'gi')).map((p, i) => i % 2 ? <mark key={i} className="rounded-sm bg-amber-200 text-slate-900">{p}</mark> : p)}</>
}

/** the matching notes under a row or card: one line until opened */
export function NoteHits({ hits, query, className }: { hits?: NoteHit[] | null; query: string; className?: string }) {
  const [open, setOpen] = useState(false)
  if (!hits?.length) return null
  const words = query.trim().split(/\s+/).filter(Boolean)
  const excerpt = (body: string) => {
    const at = words.length ? body.toLowerCase().indexOf(words[0].toLowerCase()) : 0
    const from = Math.max(0, at - 40)
    return (from ? '…' : '') + body.slice(from, from + 130) + (body.length > from + 130 ? '…' : '')
  }
  return (
    <button type="button" title={open ? 'Show less' : 'Read the full note'} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(!open) }}
      className={cx('block w-full rounded-lg bg-amber-50 px-2.5 py-1.5 text-left text-xs leading-relaxed text-slate-700', className)}>
      {(open ? hits : hits.slice(0, 1)).map((h, i) => (
        <span key={i} className="block break-words [&+&]:mt-1.5">
          <b className="font-semibold text-amber-700">{h.source}{h.who && ` on ${h.who}`}</b>{h.at && <span className="text-slate-400"> · {ago(h.at)}</span>} — <Marked text={open ? h.body : excerpt(h.body)} words={words} />
          {!open && hits.length > 1 && <span className="ml-1 font-medium text-amber-700">+{hits.length - 1} more</span>}
        </span>))}
    </button>
  )
}
