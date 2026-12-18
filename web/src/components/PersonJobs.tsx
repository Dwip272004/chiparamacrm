import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Phone, Plus } from 'lucide-react'
import { supabase, unwrap } from '../lib/supabase'
import { useRpc, useStages } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useGoCall } from '../lib/listings'
import { fmtDate } from '../lib/util'
import { PickJobModal } from './AssignModal'
import { Button, Card, Spinner } from './ui'

interface Row { id: string; job_id: string; assigned_at: string | null; created_at: string; stage_id: string | null; jobs: { id: string; name: string; pipeline_id: string | null } | null; outreach: unknown }

/** On the call screen: every job this person is on, each with its own stage, plus adding them to more. */
export default function PersonJobs({ candidateId, currentId }: { candidateId: string; currentId: string }) {
  const { canWrite } = useAuth(); const goCall = useGoCall(); const [pick, setPick] = useState(false)
  const stages = useStages()
  const rows = useQuery({
    queryKey: ['cand-jobs', candidateId],
    queryFn: () => unwrap<Row[]>(supabase.from('job_candidates').select('id,job_id,stage_id,assigned_at,created_at,jobs(id,name,pipeline_id),outreach(call_status)').eq('candidate_id', candidateId) as never),
  })
  const move = useRpc<{ p_job_candidate: string; p_stage: string }>('move_stage', { ok: 'Stage updated', invalidate: [['cand-jobs'], ['board'], ['cand-assign'], ['dashboard'], ['job-stats'], ['call-list']] })
  const listed = (r: Row) => (Array.isArray(r.outreach) ? r.outreach.length > 0 : !!r.outreach)
  const sorted = [...(rows.data ?? [])].sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId) || (a.jobs?.name ?? '').localeCompare(b.jobs?.name ?? ''))

  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-semibold text-slate-900">Jobs for this person</h3>
      <p className="mb-3 text-xs text-slate-500">Each job has its own stage.</p>
      {rows.isLoading && <Spinner />}
      <ul className="space-y-3">
        {sorted.map((r) => {
          const options = (stages.data ?? []).filter((s) => !r.jobs?.pipeline_id || s.pipeline_id === r.jobs.pipeline_id)
          return (
            <li key={r.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-medium text-slate-800" title={r.jobs?.name}>{r.jobs?.name}</span>
                {r.id === currentId ? <span className="shrink-0 rounded-full bg-brand-50 px-2 text-[11px] font-medium text-brand-700">This call</span>
                  : listed(r) && <button onClick={() => goCall([r.id], r.job_id)} title="Open the call screen for this job" className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"><Phone className="h-3 w-3" />Call for this</button>}
              </div>
              <div className="text-[11px] text-slate-500">Added {fmtDate(r.assigned_at ?? r.created_at)}</div>
              <select aria-label={`Stage for ${r.jobs?.name}`} value={r.stage_id ?? ''} disabled={!canWrite || move.isPending} onChange={(e) => move.mutate({ p_job_candidate: r.id, p_stage: e.target.value })}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white py-0 pl-2.5 pr-7 text-xs font-medium text-slate-700">
                {!r.stage_id && <option value="">No stage</option>}
                {options.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </li>)
        })}
      </ul>
      {canWrite && <Button variant="secondary" className="mt-4 w-full" onClick={() => setPick(true)}><Plus className="h-4 w-4" />Assign to other jobs…</Button>}
      {pick && <PickJobModal candidateIds={[candidateId]} claim onClose={() => setPick(false)} />}
    </Card>
  )
}
