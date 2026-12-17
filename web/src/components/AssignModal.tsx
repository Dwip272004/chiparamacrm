import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Phone, Search } from 'lucide-react'
import { useCandidateSearch, useJobs, useRpc } from '../lib/api'
import { cx, useDebounced, place, isOpenStatus } from '../lib/util'
import { useAuth } from '../lib/auth'
import { supabase, unwrap } from '../lib/supabase'
import { fetchListings, readiness, useGoCall, type Readiness } from '../lib/listings'
import { Badge, Button, Input, Modal, Spinner, useToast } from './ui'

// Add candidates TO a job (pick candidates) - used on the job board.
export function AddCandidatesModal({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const [q, setQ] = useState(''); const dq = useDebounced(q)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const res = useCandidateSearch({ q: dq, excludeJob: jobId, limit: 30 })
  const assign = useRpc<{ p_job: string; p_candidates: string[] }>('assign_candidates', { onDone: (n) => { onClose(); void n } , ok: 'Added to pipeline' })
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  return (
    <Modal open onClose={onClose} title="Add candidates to this job" wide>
      <div className="relative mb-3"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><Input autoFocus className="pl-9" placeholder="Search by name, skill, title, company, phone…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="max-h-[50vh] overflow-auto scroll-thin rounded-lg border border-slate-200">
        {res.isLoading ? <Spinner /> : res.data?.rows.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 last:border-0 hover:bg-slate-50">
            <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} className="h-4 w-4 rounded border-slate-300 accent-[#4f46e5]" />
            <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{c.full_name}</div><div className="truncate text-xs text-slate-500">{[c.current_position, c.current_organization, place(c)].filter(Boolean).join(' · ')}</div></div>
            {c.skills.slice(0, 3).map((s) => <Badge key={s}>{s}</Badge>)}
          </label>
        ))}
        {res.data?.rows.length === 0 && <div className="p-6 text-center text-sm text-slate-500">No matching candidates outside this pipeline.</div>}
      </div>
      <div className="mt-4 flex items-center justify-between"><span className="text-xs text-slate-500">{sel.size} selected · {res.data?.total.toLocaleString() ?? '…'} matches</span>
        <div className="flex gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!sel.size} loading={assign.isPending} onClick={() => assign.mutate({ p_job: jobId, p_candidates: [...sel] })}>Add {sel.size || ''} to pipeline</Button></div></div>
    </Modal>
  )
}

// Add selected candidates to one or more jobs - used on the candidate list, profile, call button and call screen.
// Each job gets its own pipeline entry and calling-list row, so they move independently.
// With callNow, the call screen opens once they are added. With claim, the new rows are held for this caller.
export function PickJobModal({ candidateIds, callNow, claim, onClose, onDone }: { candidateIds: string[]; callNow?: boolean; claim?: boolean; onClose: () => void; onDone?: () => void }) {
  const jobs = useJobs(); const [q, setQ] = useState(''); const [chosen, setChosen] = useState<Set<string>>(new Set())
  const { isAdmin, member } = useAuth(); const goCall = useGoCall(); const toast = useToast(); const qc = useQueryClient()
  // for one person, show the jobs they are already on
  const one = candidateIds.length === 1
  const current = useQuery({ queryKey: ['cand-jobs', candidateIds[0], 'pick'], enabled: one, queryFn: () => fetchListings(candidateIds) })
  const on = new Set(one ? (current.data ?? []).map((l) => l.job_id) : [])
  interface Result { jobId: string; job: string; added: number; already: number; ready: string[]; count: Record<Readiness, number> }
  const [results, setResults] = useState<Result[] | null>(null)
  const addTo = async (j: { id: string; name: string }): Promise<Result> => {
    const already = (await fetchListings(candidateIds, j.id)).length
    const added = await unwrap<number>(supabase.rpc('assign_candidates', { p_job: j.id, p_candidates: candidateIds }))
    // keep the order the people were ticked in
    const after = await fetchListings(candidateIds, j.id)
    const count: Record<Readiness, number> = { ready: 0, unlisted: 0, no_phone: 0, taken: 0, later: 0, done: 0 }
    const ready: string[] = []
    for (const id of candidateIds) {
      const l = after.find((x) => x.candidate_id === id); if (!l) continue
      const r = readiness(l, member?.user_id, isAdmin); count[r]++
      if (r === 'ready') ready.push(l.id)
      if (claim && !isAdmin && (r === 'ready' || r === 'no_phone')) await unwrap(supabase.rpc('claim_call', { p_id: l.id }))
    }
    return { jobId: j.id, job: j.name, added, already, ready, count }
  }
  const assign = useMutation({
    mutationFn: async (list: { id: string; name: string }[]) => {
      const out: Result[] = []
      for (const j of list) out.push(await addTo(j))
      return out
    },
    onSuccess: (rs) => {
      onDone?.()
      const first = rs.find((r) => r.ready.length)
      if (callNow && first) { if (rs.length > 1) toast(`Added to ${rs.length} jobs. Calling about ${first.job}.`); onClose(); goCall(first.ready, first.jobId) } else setResults(rs)
    },
    onError: (e: Error) => toast(e.message, 'err'),
    // also after a failure part-way, so the screens show what did get added
    onSettled: () => { for (const k of ['cands', 'cand', 'cand-assign', 'cand-jobs', 'board', 'jobs', 'job', 'dashboard', 'job-stats', 'job-outreach', 'call-list']) void qc.invalidateQueries({ queryKey: [k] }) },
  })
  const open = (jobs.data ?? []).filter((j) => isOpenStatus(j.status ?? 'open'))
  const list = open.filter((j) => j.name.toLowerCase().includes(q.toLowerCase()))
  const toggle = (id: string) => setChosen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

  if (results) return (
    <Modal open onClose={onClose} title={results.length > 1 ? `Added to ${results.length} jobs` : results[0].job}>
      <div className="space-y-4">
        {results.map((r) => {
          const lines: [number, string][] = [
            [r.already, 'already on this job'],
            [r.count.no_phone, 'with no phone number'],
            [r.count.unlisted, 'not put on the calling list (marked do not call, or the job is not taking calls)'],
            [r.count.taken, 'being handled by a colleague'],
            [r.count.later, 'with a callback booked for later'],
            [r.count.done, 'already called and closed'],
          ]
          return (
            <div key={r.jobId}>
              {results.length > 1 && <div className="text-sm font-semibold text-slate-900">{r.job}</div>}
              <p className="text-sm text-slate-700"><b className="font-semibold">{r.added}</b> added to the job. <b className="font-semibold text-emerald-700">{r.ready.length}</b> ready to call.</p>
              <ul className="mt-1 space-y-1 text-sm text-slate-500">{lines.filter(([n]) => n > 0).map(([n, t]) => <li key={t}>{people(n)} {t}</li>)}</ul>
              {r.ready.length > 0 && <Button size="sm" variant="secondary" className="mt-2" onClick={() => { onClose(); goCall(r.ready, r.jobId) }}><Phone className="h-3.5 w-3.5" />Start calling</Button>}
            </div>)
        })}
      </div>
      <div className="mt-5 flex justify-end"><Button onClick={onClose}>Done</Button></div>
    </Modal>
  )
  const n = candidateIds.length
  const picked = open.filter((j) => chosen.has(j.id))
  return (
    <Modal open onClose={onClose} title={callNow ? `Call ${people(n)} about which jobs?` : `Add ${n} candidate${n > 1 ? 's' : ''} to jobs`}>
      <Input autoFocus placeholder="Filter open jobs…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
      <div className="max-h-[50vh] overflow-auto scroll-thin rounded-lg border border-slate-200">
        {jobs.isLoading ? <Spinner /> : list.map((j) => (
          <label key={j.id} className={cx('flex items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0', on.has(j.id) ? 'opacity-60' : 'cursor-pointer hover:bg-brand-50')}>
            <input type="checkbox" disabled={on.has(j.id) || assign.isPending} checked={on.has(j.id) || chosen.has(j.id)} onChange={() => toggle(j.id)} className="h-4 w-4 rounded accent-[#4f46e5]" />
            <div className="min-w-0 flex-1"><div className="text-sm font-medium text-slate-800">{j.name}</div><div className="text-xs text-slate-500">{[j.company_name, place(j)].filter(Boolean).join(' · ')}</div></div>
            {on.has(j.id) ? <Badge>Already on it</Badge> : <Badge tone="brand">{j.job_candidates?.[0]?.count ?? 0} in pipeline</Badge>}
          </label>
        ))}
        {!jobs.isLoading && !list.length && <div className="p-6 text-center text-sm text-slate-500">No open jobs match.</div>}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">You can tick more than one job.</span>
        <div className="flex gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!picked.length} loading={assign.isPending} onClick={() => assign.mutate(picked.map((j) => ({ id: j.id, name: j.name })))}>{picked.length > 1 ? `Add to ${picked.length} jobs` : 'Add to job'}</Button></div>
      </div>
    </Modal>
  )
}
