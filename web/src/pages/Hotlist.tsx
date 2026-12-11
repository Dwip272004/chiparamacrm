import { useMemo, useState } from 'react'
import { ExternalLink, Mail, MapPin, Phone, Search, Star, X } from 'lucide-react'
import { useHotlist, useToggleHot } from '../lib/api'
import { Avatar, Card, Empty, Input, PageHeader, Spinner } from '../components/ui'
import { useShell } from '../components/Shell'

// The signed-in user's own starred candidates: searchable, three cards per row, scrolls inside the page.
export default function Hotlist() {
  const shell = useShell(); const hot = useHotlist(); const toggle = useToggleHot()
  const [q, setQ] = useState('')
  const all = useMemo(() => (hot.data ?? []).filter((h) => h.candidates).map((h) => h.candidates!), [hot.data])
  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return all
    return all.filter((c) => { const hay = [c.full_name, c.email, c.phone, c.current_position, c.current_organization, c.city, c.country, ...(c.skills ?? [])].join(' ').toLowerCase(); return words.every((w) => hay.includes(w)) })
  }, [all, q])

  return (
    <div className="mx-auto flex h-full max-w-[1280px] flex-col px-8 py-7">
      <PageHeader title="Hotlist" subtitle={hot.isLoading ? 'Loading…' : <><b className="font-semibold text-slate-700">{all.length}</b> starred · only you can see this</>} />
      <Card className="mb-4 p-3">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input data-search className="h-10 pl-9 pr-9" placeholder="Search your hotlist by name, role, company, location, skill, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>}</div>
      </Card>
      {hot.isLoading ? <Spinner /> : !rows.length ? (
        <Empty icon={<Star />} title={all.length ? 'No one matches your search' : 'Your hotlist is empty'} hint={all.length ? 'Try fewer words.' : 'Click the star next to any candidate to keep them here for quick contact.'} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto scroll-thin pb-2 pr-1" style={{ maxHeight: 'calc(100vh - 15rem)' }}>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {rows.map((c) => (
              <Card key={c.id} className="flex flex-col p-4 transition hover:shadow-pop">
                <div className="flex items-start gap-3">
                  <button onClick={() => shell.openCandidate(c.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><Avatar name={c.full_name} size={11} />
                    <span className="min-w-0"><span className="block truncate font-semibold text-slate-900 hover:text-brand-700">{c.full_name}</span>
                      <span className="block truncate text-xs text-slate-500">{[c.current_position, c.current_organization].filter(Boolean).join(' at ') || '—'}</span></span></button>
                  <button onClick={() => toggle.mutate({ id: c.id, on: false })} title="Remove from hotlist" className="rounded-lg p-1.5 text-amber-500 hover:bg-amber-50"><Star className="h-4 w-4" fill="currentColor" /></button>
                </div>
                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  {(c.city || c.country) && <div className="flex items-center gap-1.5 truncate"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />{[c.city, c.country].filter(Boolean).join(', ')}</div>}
                  <div className="flex items-center gap-1.5 truncate"><Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />{c.phone || <span className="text-slate-400">No phone</span>}</div>
                  <div className="flex items-center gap-1.5 truncate"><Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />{c.email || <span className="text-slate-400">No email</span>}</div>
                </div>
                {!!c.skills?.length && <div className="mt-3 flex flex-wrap gap-1">{c.skills.slice(0, 4).map((s) => <span key={s} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{s}</span>)}{c.skills.length > 4 && <span className="self-center text-[11px] text-slate-400">+{c.skills.length - 4}</span>}</div>}
                <div className="mt-auto flex gap-2 pt-4">
                  {c.phone && <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-600 text-[13px] font-medium text-white hover:bg-brand-700"><Phone className="h-3.5 w-3.5" />Call</a>}
                  {c.email && <a href={`mailto:${c.email}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50"><Mail className="h-3.5 w-3.5" />Email</a>}
                  {c.linkedin_url && <a href={c.linkedin_url.startsWith('http') ? c.linkedin_url : `https://${c.linkedin_url}`} target="_blank" rel="noreferrer" title="LinkedIn" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"><ExternalLink className="h-3.5 w-3.5" /></a>}
                </div>
              </Card>))}
          </div>
        </div>
      )}
    </div>
  )
}
