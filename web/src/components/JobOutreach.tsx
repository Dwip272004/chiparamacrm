import { useState } from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Check, Copy, Download, Mail, MessageSquare, Phone, PhoneCall, Users } from 'lucide-react'
import { supabase, unwrap } from '../lib/supabase'
import { statusMeta } from '../lib/calling'
import { cx } from '../lib/util'
import { Badge, Button, Card, Empty, Segmented, Spinner, useToast } from './ui'
import JobCalling from './JobCalling'
import { useShell } from './Shell'

interface Person {
  job_candidate_id: string; candidate_id: string; name: string; phone: string | null; email: string | null; title: string | null; listed: boolean
  call_status: string; sms_status: string; email_status: string; linkedin_status: string; dnc: boolean; email_opt_out: boolean
}
type View = 'report' | 'call' | 'sms' | 'email'
type Channel = 'call' | 'sms' | 'email' | 'linkedin'

const SENT = ['sent', 'delivered', 'replied', 'interested', 'not_interested', 'opted_out']
const reached = (p: Person, ch: Channel) => (ch === 'call' ? p.call_status !== 'not_called' : SENT.includes(p[`${ch}_status`]))
const blocked = (p: Person, ch: Channel) => p.dnc || (ch === 'email' && p.email_opt_out)
const contact = (p: Person, ch: Channel) => (ch === 'email' ? p.email : ch === 'linkedin' ? '-' : p.phone)
const LABEL: Record<Channel, string> = { call: 'Calls', sms: 'SMS', email: 'Email', linkedin: 'LinkedIn' }

/** Splits a job's candidates, for one channel, into done / still to do / cannot be contacted. */
const split = (people: Person[], ch: Channel) => {
  const done = people.filter((p) => reached(p, ch))
  const open = people.filter((p) => !reached(p, ch) && !blocked(p, ch))
  return { done, todo: open.filter((p) => contact(p, ch)), missing: open.filter((p) => !contact(p, ch)) }
}

export default function JobOutreach({ jobId }: { jobId: string }) {
  const [view, setView] = useState<View>('report')
  const q = useQuery({ queryKey: ['job-outreach', jobId], queryFn: () => unwrap<Person[]>(supabase.rpc('job_outreach', { p_job_id: jobId })) })
  if (q.isLoading) return <Spinner />
  if (q.error) return <Card className="p-5 text-sm text-red-600">{(q.error as Error).message}</Card>
  const people = q.data ?? []
  const any = (p: Person) => (['call', 'sms', 'email', 'linkedin'] as const).some((c) => reached(p, c))
  const done = people.filter(any).length
  const excluded = people.filter((p) => !any(p) && p.dnc).length
  const remaining = people.length - done - excluded
  const pct = people.length ? Math.round((done / people.length) * 100) : 0

  return (
    <div className="space-y-5">
      <Segmented value={view} onChange={setView} options={[
        { value: 'report', label: 'Status report' },
        { value: 'call', label: 'Calls', count: split(people, 'call').todo.length },
        { value: 'sms', label: 'SMS', count: split(people, 'sms').todo.length },
        { value: 'email', label: 'Email', count: split(people, 'email').todo.length },
      ]} />

      {view === 'report' && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {([['Candidates on this job', people.length, 'text-slate-900'], [`Outreached (${pct}%)`, done, 'text-emerald-600'], ['Remaining', remaining, 'text-amber-600'], ['Do not contact', excluded, 'text-slate-400']] as const).map(([l, n, c]) => (
              <Card key={l} className="px-4 py-3.5"><div className={cx('text-2xl font-semibold tabular-nums', c)}>{n.toLocaleString()}</div><div className="text-xs text-slate-500">{l}</div></Card>))}
          </div>
          <Card className="overflow-x-auto p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">By means</h3>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 [&>th]:py-2 [&>th]:pr-4"><th>Channel</th><th>Outreached</th><th>Remaining</th><th>No phone / email</th><th className="w-1/3">Progress</th></tr></thead>
              <tbody>
                {(['call', 'sms', 'email', 'linkedin'] as const).map((ch) => {
                  const s = split(people, ch); const all = s.done.length + s.todo.length + s.missing.length
                  return (
                    <tr key={ch} className="border-b border-slate-100 last:border-0 [&>td]:py-2.5 [&>td]:pr-4">
                      <td className="font-medium text-slate-800">{LABEL[ch]}</td><td className="tabular-nums">{s.done.length}</td><td className="tabular-nums">{s.todo.length}</td><td className="tabular-nums text-slate-400">{s.missing.length}</td>
                      <td><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${all ? (s.done.length / all) * 100 : 0}%` }} /></div></td>
                    </tr>)
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate-500">“Outreached” counts a person once, however many ways they were contacted. One person can appear under several channels.</p>
          </Card>
        </>
      )}

      {view !== 'report' && <Queue key={view} jobId={jobId} channel={view} people={people} />}
      {view === 'call' && <JobCalling jobId={jobId} />}
      {view === 'report' && !people.length && <Empty icon={<Users />} title="No candidates on this job yet" />}
    </div>
  )
}

const PAGE = 200

function Queue({ jobId, channel, people }: { jobId: string; channel: 'call' | 'sms' | 'email'; people: Person[] }) {
  const toast = useToast(); const qc = useQueryClient(); const shell = useShell()
  const { todo, done, missing } = split(people, channel)
  const [tab, setTab] = useState<'todo' | 'done'>('todo'); const [sel, setSel] = useState<Set<string>>(new Set()); const [limit, setLimit] = useState(PAGE)
  const rows = tab === 'todo' ? todo : done
  const chosen = rows.filter((p) => sel.has(p.job_candidate_id))
  const target = chosen.length ? chosen : rows
  const mark = useMutation({
    mutationFn: (status: string) => unwrap<number>(supabase.rpc('set_outreach_status', { p_ids: chosen.map((p) => p.job_candidate_id), p_channel: channel, p_status: status })),
    onSuccess: (n) => { toast(`Updated ${n} candidates`); setSel(new Set()); for (const k of ['job-outreach', 'call-list']) void qc.invalidateQueries({ queryKey: [k, ...(k === 'job-outreach' ? [jobId] : [])] }) },
    onError: (e: Error) => toast(e.message, 'err'),
  })
  const value = (p: Person) => (channel === 'email' ? p.email : p.phone) ?? ''
  const copy = () => { void navigator.clipboard.writeText(target.map(value).filter(Boolean).join(channel === 'email' ? '; ' : ', ')); toast(`Copied ${target.length} ${channel === 'email' ? 'email addresses' : 'numbers'}`) }
  const csv = () => {
    // a leading = + - @ would be run as a formula by Excel
    const cell = (v: string) => `"${(/^[=+\-@\t]/.test(v) && !/^\+[\d\s().-]+$/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`
    const text = [['name', 'phone', 'email', 'title'], ...target.map((p) => [p.name, p.phone ?? '', p.email ?? '', p.title ?? ''])].map((r) => r.map(cell).join(',')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${channel}-list.csv`; a.click(); URL.revokeObjectURL(a.href)
  }
  const all = rows.length > 0 && chosen.length === rows.length
  const Icon = channel === 'email' ? Mail : channel === 'sms' ? MessageSquare : Phone

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <Segmented value={tab} onChange={(v) => { setTab(v); setSel(new Set()); setLimit(PAGE) }} options={[{ value: 'todo', label: channel === 'call' ? 'Not called' : 'Not sent', count: todo.length }, { value: 'done', label: channel === 'call' ? 'Called' : 'Sent', count: done.length }]} />
        {!!missing.length && <span className="text-xs text-slate-400">{missing.length} more have no {channel === 'email' ? 'email' : 'phone number'}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {channel === 'call'
            ? <Link to={`/calling?job=${jobId}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-[13px] font-medium text-white hover:bg-brand-700"><PhoneCall className="h-3.5 w-3.5" />Open calling list</Link>
            : (
              <>
                <Button size="sm" variant="secondary" disabled={!target.length} onClick={copy}><Copy className="h-3.5 w-3.5" />Copy {chosen.length ? chosen.length : 'all'} {channel === 'email' ? 'emails' : 'numbers'}</Button>
                <Button size="sm" variant="secondary" disabled={!target.length} onClick={csv}><Download className="h-3.5 w-3.5" />CSV</Button>
                <Button size="sm" loading={mark.isPending} disabled={!chosen.length} onClick={() => mark.mutate(tab === 'todo' ? 'sent' : 'not_started')}><Check className="h-3.5 w-3.5" />{tab === 'todo' ? 'Mark as sent' : 'Move back to not sent'}{chosen.length ? ` (${chosen.length})` : ''}</Button>
              </>)}
        </div>
      </div>
      {!rows.length ? <Empty icon={<Icon />} title={tab === 'todo' ? 'Nobody left to contact here' : 'Nobody contacted this way yet'} /> : (
        <table className="w-full text-sm">
          <thead><tr className="border-b border-slate-200/80 bg-slate-50/70 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 [&>th]:py-2.5 [&>th]:pr-4">
            <th className="w-10 !pl-4">{channel !== 'call' && <input type="checkbox" aria-label="Select all" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((p) => p.job_candidate_id)))} />}</th><th>Candidate</th><th>{channel === 'email' ? 'Email' : 'Phone'}</th><th>Status</th>
          </tr></thead>
          <tbody>
            {rows.slice(0, limit).map((p) => {
              const meta = statusMeta(channel === 'call' ? 'call' : channel, channel === 'call' ? p.call_status : p[`${channel}_status`])
              return (
                <tr key={p.job_candidate_id} className="border-b border-slate-100 last:border-0 [&>td]:py-2 [&>td]:pr-4">
                  <td className="!pl-4">{channel !== 'call' && <input type="checkbox" aria-label={`Select ${p.name}`} checked={sel.has(p.job_candidate_id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(p.job_candidate_id)) n.delete(p.job_candidate_id); else n.add(p.job_candidate_id); return n })} />}</td>
                  <td><button onClick={() => shell.openCandidate(p.candidate_id)} className="font-medium text-slate-900 hover:text-brand-700">{p.name}</button>{p.title && <div className="text-xs text-slate-500">{p.title}</div>}</td>
                  <td><a className="text-brand-700 hover:underline" href={channel === 'email' ? `mailto:${p.email}` : channel === 'sms' ? `sms:${p.phone}` : `tel:${p.phone}`}>{value(p)}</a></td>
                  <td><Badge tone={meta?.tone ?? 'slate'} dot>{meta?.label}</Badge></td>
                </tr>)
            })}
          </tbody>
        </table>)}
      {rows.length > limit && <div className="border-t border-slate-100 p-3 text-center"><Button size="sm" variant="ghost" onClick={() => setLimit(limit + PAGE)}>Show more ({rows.length - limit} left)</Button></div>}
    </Card>
  )
}
