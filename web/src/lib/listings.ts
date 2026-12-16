// Where a candidate sits on jobs and calling lists, and how to jump straight into a call.
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { supabase, unwrap } from './supabase'
import { callBucket, claimOf, isWaiting, type CallRow } from './calling'

type Outreach = Pick<CallRow, 'call_status' | 'call_assigned_to' | 'claimed_at' | 'updated_at' | 'callback_at' | 'last_called_at' | 'call_attempts'>
export interface Listing {
  id: string; job_id: string; candidate_id: string
  jobs: { id: string; name: string; job_code: string | null } | null
  candidates: { phone: string | null } | null
  outreach: Outreach | Outreach[] | null
}
export const outreachOf = (l: Listing) => (Array.isArray(l.outreach) ? l.outreach[0] : l.outreach) ?? null

export function fetchListings(candidateIds: string[], jobId?: string) {
  const q = supabase.from('job_candidates')
    .select('id,job_id,candidate_id,jobs(id,name,job_code),candidates(phone),outreach(call_status,call_assigned_to,claimed_at,updated_at,callback_at,last_called_at,call_attempts)')
    .in('candidate_id', candidateIds)
  return unwrap<Listing[]>((jobId ? q.eq('job_id', jobId) : q) as never)
}

export type Readiness = 'ready' | 'unlisted' | 'no_phone' | 'taken' | 'later' | 'done'
export function readiness(l: Listing, me: string | undefined, isAdmin: boolean): Readiness {
  const o = outreachOf(l)
  if (!o) return 'unlisted'
  if (!l.candidates?.phone) return 'no_phone'
  if (!isAdmin && claimOf(o, me) === 'taken') return 'taken'
  if (callBucket(o) === 'done') return 'done'
  return isWaiting(o) ? 'later' : 'ready'
}

/** Opens the call screen on the first of these; "next" then walks through just these people. */
export function useGoCall() {
  const navigate = useNavigate(); const qc = useQueryClient()
  return (jobCandidateIds: string[], jobId: string) => {
    qc.removeQueries({ queryKey: ['call-list'] })   // a cached list would not contain people added a moment ago
    const only = jobCandidateIds.length > 1 ? `&only=${jobCandidateIds.join(',')}` : ''
    navigate(`/calling/${jobCandidateIds[0]}?job=${jobId}${only}`)
  }
}
