import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from './supabase'
import type { Candidate, CandidateRow, Job, JobCandidate, Member, Note, NoteHit, Stage, Task } from './types'
import { useToast } from '../components/ui'

export const keys = {
  dash: ['dashboard'], cands: ['cands'], cand: (id: string) => ['cand', id], jobs: ['jobs'], job: (id: string) => ['job', id],
}

import { compileBool, isBooleanQuery } from './boolean'
export interface SearchArgs { q?: string; city?: string; skill?: string; excludeJob?: string; limit?: number; offset?: number; contact?: string; hasSkills?: string; hasResume?: string; hasLinkedin?: string; hasEmail?: string; hasPhone?: string; stage?: string; place?: string; skillExact?: string; tag?: string; hasNote?: string; noteQ?: string; addedFrom?: string; addedBefore?: string }
export function useCandidateSearch(a: SearchArgs, enabled = true) {
  return useQuery({
    queryKey: [...keys.cands, a], enabled, placeholderData: (p) => p,
    queryFn: async () => unwrap<{ total: number; rows: CandidateRow[] }>(supabase.rpc('search_candidates', {
      p_q: a.q && !isBooleanQuery(a.q) ? a.q : null, p_q_rpn: a.q && isBooleanQuery(a.q) ? compileBool(a.q) : null, p_city: a.city || null, p_skill_rpn: compileBool(a.skill), p_exclude_job: a.excludeJob || null, p_limit: a.limit ?? 50, p_offset: a.offset ?? 0,
      p_contact: a.contact || null, p_has_skills: a.hasSkills || null, p_has_resume: a.hasResume || null, p_has_linkedin: a.hasLinkedin || null, p_has_email: a.hasEmail || null, p_has_phone: a.hasPhone || null,
      p_stage: a.stage || null, p_place: a.place || null, p_skill_exact: a.skillExact || null, p_tag: a.tag || null, p_has_note: a.hasNote || null, p_note_q: a.noteQ?.trim() || null,
      p_added_from: a.addedFrom ?? null, p_added_before: a.addedBefore ?? null,
    })),
  })
}
export const useJobNoteHits = (q: string, enabled: boolean) => useQuery({
  queryKey: ['job-note-hits', q], enabled, placeholderData: (p) => p,
  queryFn: () => unwrap<{ job_id: string; notes: NoteHit[] }[]>(supabase.rpc('job_note_hits', { p_q: q.trim() || null })),
})
export const useLocationOptions = () => useQuery({
  queryKey: ['location-options'], staleTime: 10 * 60_000, queryFn: () => unwrap<{ label: string; n: number }[]>(supabase.rpc('location_options')),
})
export const useCandidateTags = () => useQuery({
  queryKey: [...keys.cands, 'tags'], queryFn: () => unwrap<{ tag: string; n: number }[]>(supabase.rpc('candidate_tags')),
})
export const useCandidate = (id?: string) => useQuery({
  queryKey: keys.cand(id ?? ''), enabled: !!id,
  queryFn: () => unwrap<Candidate>(supabase.from('candidates').select('*').eq('id', id!).single()),
})
export const useWorkExperience = (id: string) => useQuery({
  queryKey: ['cand-exp', id],
  // listed newest first, in the order the source gave them
  queryFn: async () => (await unwrap<{ id: string; title: string | null; company: string | null; is_current: boolean | null; raw: { position?: number } | null }[]>(
    supabase.from('candidate_work_experience').select('id,title,company,is_current,raw').eq('candidate_id', id))).sort((x, y) => (x.raw?.position ?? 99) - (y.raw?.position ?? 99)),
})
export interface Assignment extends JobCandidate { jobs: { id: string; name: string; status: string | null; company_name: string | null; pipeline_id: string | null } }
export const useCandidateAssignments = (id?: string) => useQuery({
  queryKey: ['cand-assign', id], enabled: !!id,
  queryFn: () => unwrap<Assignment[]>(supabase.from('job_candidates').select('*, jobs(id,name,status,company_name,pipeline_id)').eq('candidate_id', id!).order('stage_updated_at', { ascending: false })),
})
export const useStages = (pipelineId?: string | null) => useQuery({
  queryKey: ['stages', pipelineId ?? 'all'],
  queryFn: () => unwrap<Stage[]>((pipelineId ? supabase.from('pipeline_stages').select('*').eq('pipeline_id', pipelineId) : supabase.from('pipeline_stages').select('*')).order('sort_order')),
  staleTime: 5 * 60_000,
})
export const useNotes = (f: { candidate?: string; job?: string }) => useQuery({
  queryKey: ['notes', f], enabled: !!(f.candidate || f.job),
  queryFn: () => unwrap<Note[]>(supabase.from('notes').select('*').match(f.candidate ? { candidate_id: f.candidate } : { job_id: f.job! }).order('created_at', { ascending: false }).limit(200)),
})
export const useTasks = (scope: 'mine' | 'all' | 'done', filter?: { candidate?: string; job?: string }, userId?: string) => useQuery({
  queryKey: ['tasks', scope, filter, userId],
  queryFn: () => {
    let q = supabase.from('tasks').select('*').order('due_at', { ascending: true, nullsFirst: false }).limit(300)
    if (filter?.candidate) q = q.eq('candidate_id', filter.candidate)
    if (filter?.job) q = q.eq('job_id', filter.job)
    if (scope === 'done') q = q.eq('status', 'done'); else q = q.neq('status', 'done')
    if (scope === 'mine' && userId) q = q.eq('assigned_to', userId)
    return unwrap<Task[]>(q)
  },
})
export const useJobs = () => useQuery({
  queryKey: keys.jobs,
  queryFn: () => unwrap<(Job & { job_candidates: { count: number }[] })[]>(supabase.from('jobs').select('*, job_candidates(count)').order('rc_updated_at', { ascending: false, nullsFirst: false }).limit(1000)),
})
export const useJob = (id?: string) => useQuery({ queryKey: keys.job(id ?? ''), enabled: !!id, queryFn: () => unwrap<Job>(supabase.from('jobs').select('*').eq('id', id!).single()) })
export interface BoardRow extends JobCandidate {
  candidates: CandidateRow & { tags?: string[] | null }
  outreach?: { call_status: string; rcs_status: string; email_status: string; linkedin_status: string } | null
}
/** every note on the people in one job */
export const useJobPeopleNotes = (jobId: string) => useQuery({
  queryKey: ['notes', 'job-people', jobId],
  queryFn: () => unwrap<{ candidate_id: string; notes: NoteHit[] }[]>(supabase.rpc('job_people_notes', { p_job: jobId })),
})
export const useBoard = (jobId?: string) => useQuery({
  queryKey: ['board', jobId], enabled: !!jobId,
  queryFn: () => unwrap<BoardRow[]>(supabase.from('job_candidates').select('*, candidates(id,full_name,email,phone,current_position,current_organization,city,state,country,skills,experience_years,rc_updated_at,sync_status,off_limit,tags), outreach(call_status,rcs_status,email_status,linkedin_status)').eq('job_id', jobId!).limit(2000)),
})
export interface JobStat { job_id: string; total: number; last_move: string | null; stale: number; stages: { name: string; n: number }[]; people: { id: string; name: string }[] }
export const useJobStats = () => useQuery({
  queryKey: ['job-stats'], staleTime: 60_000,
  queryFn: async () => new Map((await unwrap<JobStat[]>(supabase.rpc('job_stats'))).map((s) => [s.job_id, s])),
})
export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: () => unwrap<Member[]>(supabase.from('team_members').select('*').order('full_name')), staleTime: 60_000 })
export const useInsights = () => useQuery({ queryKey: ['insights'], queryFn: () => unwrap<any>(supabase.rpc('dashboard_insights')), staleTime: 5 * 60_000 })
export const useDashboard = () => useQuery({ queryKey: keys.dash, queryFn: () => unwrap<any>(supabase.rpc('dashboard')), refetchInterval: 60_000 })

// Generic RPC mutation that refreshes whatever it touched and reports errors as toasts.
export function useRpc<A extends object>(fn: string, opts: { ok?: string; invalidate?: unknown[][]; onDone?: (r: any) => void } = {}) {
  const qc = useQueryClient(); const toast = useToast()
  return useMutation({
    mutationFn: (args: A) => unwrap<any>(supabase.rpc(fn, args as never)),
    onSuccess: (r) => {
      opts.ok && toast(opts.ok)
      ;(opts.invalidate ?? [['cands'], ['cand'], ['cand-assign'], ['board'], ['jobs'], ['job'], ['notes'], ['tasks'], ['dashboard'], ['job-stats']]).forEach((k) => qc.invalidateQueries({ queryKey: k }))
      opts.onDone?.(r)
    },
    onError: (e: Error) => toast(e.message, 'err'),
  })
}

// ---------- Hotlist (each user's own starred candidates) ----------
export interface HotItem { candidate_id: string; created_at: string; candidates: { id: string; full_name: string; email: string | null; phone: string | null; current_position: string | null; current_organization: string | null; city: string | null; country: string | null; linkedin_url: string | null; skills: string[] } | null }
export const useHotlist = () => useQuery({
  queryKey: ['hotlist'], staleTime: 30_000,
  queryFn: () => unwrap<HotItem[]>(supabase.from('hotlist').select('candidate_id,created_at,candidates(id,full_name,email,phone,current_position,current_organization,city,country,linkedin_url,skills)').order('created_at', { ascending: false }) as never),
})
export function useToggleHot() {
  const qc = useQueryClient(); const toast = useToast()
  return useMutation({
    mutationFn: (a: { id: string; on: boolean }) => unwrap<boolean>(supabase.rpc('toggle_hotlist', { p_candidate: a.id, p_on: a.on })),
    onSuccess: (_r, a) => { toast(a.on ? 'Added to your hotlist' : 'Removed from your hotlist'); void qc.invalidateQueries({ queryKey: ['hotlist'] }) },
    onError: (e: Error) => toast(e.message, 'err'),
  })
}

// ---------- Enrichment ----------
export type EnrichStatus = 'pending' | 'approved' | 'rejected' | 'enriched' | 'not_found' | 'cancelled'
export interface EnrichmentReq {
  id: string; candidate_id: string; requested_by: string; requested_by_name: string | null; needs: string[]; note: string | null
  priority: 'normal' | 'urgent'; status: EnrichStatus; decided_by_name: string | null; decision_note: string | null; decided_at: string | null
  completed_by_name: string | null; result_note: string | null; found_email: string | null; found_phone: string | null
  completed_at: string | null; created_at: string
  candidates: { id: string; full_name: string; email: string | null; phone: string | null; current_position: string | null; current_organization: string | null; city: string | null; country: string | null; linkedin_url: string | null; recruiter_profile_url: string | null } | null
}
export interface EnrichEvent { id: number; request_id: string; actor_name: string | null; action: string; detail: string | null; created_at: string }
export const ENRICH_KEYS = [['enrich'], ['enrich-counts'], ['cand-enrich'], ['notifs'], ['cand'], ['cands'], ['board']]
export const useEnrichment = () => useQuery({
  queryKey: ['enrich'],
  queryFn: () => unwrap<EnrichmentReq[]>(supabase.from('enrichment_requests').select('*, candidates(id,full_name,email,phone,current_position,current_organization,city,country,linkedin_url,recruiter_profile_url)').order('created_at', { ascending: false }).limit(500)),
})
export const useEnrichmentEvents = (id?: string) => useQuery({
  queryKey: ['enrich-events', id], enabled: !!id,
  queryFn: () => unwrap<EnrichEvent[]>(supabase.from('enrichment_events').select('*').eq('request_id', id!).order('created_at')),
})
export const useEnrichmentCounts = () => useQuery({ queryKey: ['enrich-counts'], queryFn: () => unwrap<Record<string, number>>(supabase.rpc('enrichment_counts')), refetchInterval: 60_000 })
export const useCandidateEnrichment = (candidateId?: string) => useQuery({
  queryKey: ['cand-enrich', candidateId], enabled: !!candidateId,
  queryFn: async () => {
    const { data, error } = await supabase.from('enrichment_requests').select('*').eq('candidate_id', candidateId!).order('created_at', { ascending: false }).limit(1)
    if (error) throw error
    return (data?.[0] ?? null) as Omit<EnrichmentReq, 'candidates'> | null
  },
})

// ---------- Notifications ----------
export interface Notif { id: string; kind: string; title: string; body: string | null; link: string | null; candidate_id: string | null; is_read: boolean; created_at: string }
export const useNotifications = () => useQuery({
  queryKey: ['notifs'],
  queryFn: () => unwrap<Notif[]>(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(40)),
})

// ---------- Chat ----------
export interface ChatMsg { id: string; author_id: string; author_name: string | null; body: string; candidate_id: string | null; candidate_name: string | null; reply_to: string | null; created_at: string }
export const useChat = (candidate?: string | null) => useQuery({
  queryKey: ['chat', candidate ?? 'all'],
  queryFn: async () => {
    let q = supabase.from('chat_messages').select('*').order('created_at', { ascending: false }).limit(300)
    if (candidate) q = q.eq('candidate_id', candidate)
    return (await unwrap<ChatMsg[]>(q)).reverse()
  },
})
export const useChatUnread = () => useQuery({ queryKey: ['chat-unread'], queryFn: () => unwrap<number>(supabase.rpc('chat_unread')), refetchInterval: 120_000 })

// ---------- Calling (merged from the calling software) ----------
import type { CallRow, OutreachActivity } from './calling'
const CALL_SELECT = '*, job_candidates(id,job_id,candidate_id,stage_name,assigned_at,created_at,candidates(id,full_name,email,alt_email,phone,phone_2,phone_3,linkedin_url,recruiter_profile_url,current_position,current_organization,city,state,country,experience_years,open_to_work,skills,created_at,rc_created_at),jobs(id)), candidate_batches(id,tag)'
const CALL_JOB_SELECT = 'id,job_code,name,company_name,city,country,work_mode,employment_type,experience,compensation,openings,skills,summary,responsibilities,requirements,description'
async function fetchAllRows<T>(build: () => { range: (a: number, b: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }> }): Promise<T[]> {
  const size = 1000; let from = 0; let all: T[] = []
  for (;;) {
    const { data, error } = await build().range(from, from + size - 1)
    if (error) throw new Error(error.message)
    all = all.concat(data ?? [])
    if ((data ?? []).length < size) return all
    from += size
  }
}
/** The shared calling pool: every candidate on a calling list (callers and admins all see it; claimed ones show who has them). */
export const useCallList = () => useQuery({
  queryKey: ['call-list'], staleTime: 30_000,
  queryFn: async () => {
    const rows = await fetchAllRows<CallRow>(() => supabase.from('outreach').select(CALL_SELECT).order('created_at', { ascending: false }).order('job_candidate_id') as never)
    const ids = [...new Set(rows.map((r) => r.job_candidates.job_id))]
    if (!ids.length) return rows
    const jobs = new Map((await unwrap<NonNullable<CallRow['job_candidates']['jobs']>[]>(supabase.from('jobs').select(CALL_JOB_SELECT).in('id', ids))).map((j) => [j.id, j]))
    return rows.map((r) => ({ ...r, job_candidates: { ...r.job_candidates, jobs: jobs.get(r.job_candidates.job_id) ?? null } }))
  },
})
export const useCallers = (enabled = true) => useQuery({
  queryKey: ['callers'], enabled, staleTime: 60_000,
  queryFn: () => unwrap<Member[]>(supabase.from('team_members').select('*').in('role', ['manager', 'recruiter']).eq('is_active', true).order('full_name')),
})
export const useOutreachActivity = (id?: string) => useQuery({
  queryKey: ['outreach-activity', id], enabled: !!id,
  queryFn: () => unwrap<OutreachActivity[]>(supabase.from('outreach_activity').select('*').eq('job_candidate_id', id!).order('created_at', { ascending: false }).limit(50)),
})
