import { useState } from 'react'
import { Phone } from 'lucide-react'
import { fetchListings, outreachOf, useGoCall, type Listing } from '../lib/listings'
import { PickJobModal } from './AssignModal'
import { Button, Modal, useToast } from './ui'

/** Call this person: straight to the call screen if they are on one list, otherwise ask which job. */
export default function CallButton({ candidateId, compact }: { candidateId: string; compact?: boolean }) {
  const goCall = useGoCall(); const toast = useToast()
  const [busy, setBusy] = useState(false); const [choose, setChoose] = useState<Listing[] | null>(null); const [pick, setPick] = useState(false)
  const start = async () => {
    setBusy(true)
    try {
      const listed = (await fetchListings([candidateId])).filter((l) => outreachOf(l))
      if (listed.length === 1) goCall([listed[0].id], listed[0].job_id)
      else if (listed.length) setChoose(listed)
      else setPick(true)
    } catch (e) { toast((e as Error).message, 'err') } finally { setBusy(false) }
  }
  return (
    // clicks must not reach the table row underneath
    <div className="inline-block" onClick={(e) => e.stopPropagation()}>
      {compact
        ? <button onClick={() => void start()} disabled={busy} title="Call this candidate" aria-label="Call this candidate" className="flex h-6 items-center gap-1 rounded-md bg-emerald-600 px-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><Phone className="h-3 w-3" />Call</button>
        : <Button variant="secondary" loading={busy} onClick={() => void start()}><Phone className="h-4 w-4" />Call</Button>}
      {choose && (
        <Modal open onClose={() => setChoose(null)} title="Call about which job?">
          <div className="overflow-hidden rounded-lg border border-slate-200 text-left">
            {choose.map((l) => (
              <button key={l.id} onClick={() => goCall([l.id], l.job_id)} className="block w-full border-b border-slate-100 px-3 py-2.5 text-left text-sm font-medium text-slate-800 last:border-0 hover:bg-brand-50">
                <span className="mr-2 font-mono text-xs text-slate-400">{l.jobs?.job_code}</span>{l.jobs?.name}
              </button>))}
          </div>
          <Button variant="ghost" size="sm" className="mt-3" onClick={() => { setChoose(null); setPick(true) }}>A different job…</Button>
        </Modal>)}
      {pick && <PickJobModal candidateIds={[candidateId]} callNow onClose={() => setPick(false)} />}
    </div>
  )
}
