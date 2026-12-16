import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Phone, Search } from 'lucide-react'
import { useCandidateSearch, useJobs, useRpc } from '../lib/api'
import { useDebounced, place, isOpenStatus } from '../lib/util'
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

// Add selected candidates to a job (pick a job) - used on the candidate list, profile and call button.
// With callNow, the call screen opens on the first of them as soon as they are added.
export function PickJobModal({ candidateIds, callNow, onClose, onDone }: { candidateIds: string[]; callNow?: boolean; onClose: () => void; onDone?: () => void }) {
  const jobs = useJobs(); const [q, setQ] = useState('')
  const { isAdmin, member } = useAuth(); const goCall = useGoCall(); const toast = useToast(); const qc = useQueryClient()
  const [result, setResult] = useState<null | { jobId: string; job: string; added: number; already: number; ready: string[]; count: Record<Readiness, number> }>(null)
  const assign = useMutation({
    mutationFn: async (j: { id: string; name: string }) => {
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
      }
      return { jobId: j.id, job: j.name, added, already, ready, count }
    },
    onSuccess: (r) => {
      for (const k of ['cands', 'cand', 'cand-assign', 'board', 'jobs', 'job', 'dashboard', 'job-stats', 'job-outreach', 'call-list']) void qc.invalidateQueries({ queryKey: [k] })
      onDone?.()
      if (callNow && r.ready.length) { onClose(); goCall(r.ready, r.jobId) } else setResult(r)
    },
    onError: (e: Error) => toast(e.message, 'err'),
  })
  const list = (jobs.data ?? []).filter((j) => isOpenStatus(j.status ?? 'open') && j.name.toLowerCase().includes(q.toLowerCase()))
  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

  if (result) {
    const lines: [number, string][] = [
      [result.already, 'already on this job'],
      [result.count.no_phone, 'with no phone number'],
      [result.count.unlisted, 'not put on the calling list (marked do not call, or the job is not taking calls)'],
      [result.count.taken, 'being handled by a colleague'],
      [result.count.later, 'with a callback booked for later'],
      [result.count.done, 'already called and closed'],
    ]
    return (
      <Modal open onClose={onClose} title={result.job}>
        <p className="text-sm text-slate-700"><b className="font-semibold">{result.added}</b> added to the job. <b className="font-semibold text-emerald-700">{result.ready.length}</b> ready to call.</p>
        <ul className="mt-2 space-y-1 text-sm text-slate-500">{lines.filter(([n]) => n > 0).map(([n, t]) => <li key={t}>{people(n)} {t}</li>)}</ul>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Done</Button>
          {result.ready.length > 0 && <Button onClick={() => { onClose(); goCall(result.ready, result.jobId) }}><Phone className="h-4 w-4" />Start calling</Button>}</div>
      </Modal>
    )
  }
  const n = candidateIds.length
  return (
    <Modal open onClose={onClose} title={callNow ? `Call ${people(n)} about which job?` : `Add ${n} candidate${n > 1 ? 's' : ''} to a job`}>
      <Input autoFocus placeholder="Filter open jobs…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
      <div className="max-h-[50vh] overflow-auto scroll-thin rounded-lg border border-slate-200">
        {jobs.isLoading ? <Spinner /> : list.map((j) => (
          <button key={j.id} disabled={assign.isPending} onClick={() => assign.mutate({ id: j.id, name: j.name })} className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-brand-50">
            <div><div className="text-sm font-medium text-slate-800">{j.name}</div><div className="text-xs text-slate-500">{[j.company_name, place(j)].filter(Boolean).join(' · ')}</div></div>
            <Badge tone="brand">{j.job_candidates?.[0]?.count ?? 0} in pipeline</Badge>
          </button>
        ))}
        {!jobs.isLoading && !list.length && <div className="p-6 text-center text-sm text-slate-500">No open jobs match.</div>}
      </div>
    </Modal>
  )
}
