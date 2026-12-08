import { useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, FileUp } from 'lucide-react'
import { supabase, unwrap } from '../lib/supabase'
import { downloadTemplate, mapTable, parseDelimited } from '../lib/calling'
import { Badge, Button, Input, Label, Modal, Textarea, useToast } from './ui'

/** Bulk import into the candidate database. Every person in the file gets this import's tag. */
export default function ImportCandidates({ onClose, defaultTag = '' }: { onClose: () => void; defaultTag?: string }) {
  const toast = useToast(); const qc = useQueryClient(); const file = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(''); const [name, setName] = useState(''); const [tag, setTag] = useState(defaultTag); const [source, setSource] = useState('')
  const [done, setDone] = useState(0)
  const mapped = useMemo(() => mapTable(parseDelimited(text)), [text])
  const m = useMutation({
    mutationFn: async () => {
      const total = { new_people: 0, existing: 0, skipped: 0 }
      setDone(0)
      for (let i = 0; i < mapped.valid.length; i += 200) {
        const r = await unwrap<typeof total>(supabase.rpc('import_candidates', { p_rows: mapped.valid.slice(i, i + 200), p_tag: tag.trim(), p_source: source.trim() || null }))
        total.new_people += r.new_people; total.existing += r.existing; total.skipped += r.skipped
        setDone(Math.min(i + 200, mapped.valid.length))
      }
      return total
    },
    onSuccess: (t) => { toast(`Imported ${t.new_people} new, ${t.existing} already in the CRM, all tagged “${tag.trim()}”`); onClose() },
    onError: (e: Error) => toast(e.message, 'err'),
    onSettled: () => { void qc.invalidateQueries() },
  })
  return (
    <Modal open onClose={onClose} title="Bulk import candidates" wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <input ref={file} type="file" accept=".csv,.tsv,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setName(f.name) } e.target.value = '' }} />
          <Button variant="secondary" onClick={() => file.current?.click()}><FileUp className="h-4 w-4" />Choose a CSV file</Button>
          <Button variant="ghost" onClick={downloadTemplate}><Download className="h-4 w-4" />Download the template</Button>{name && <Badge tone="brand">{name}</Badge>}
        </div>
        <div><Label hint="or paste rows from a spreadsheet, first row = headings">Candidates</Label><Textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setName('') }} placeholder="name, current title, company, location, phone, work email, skills…" className="font-mono text-xs" /></div>
        {!!text.trim() && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex flex-wrap gap-2"><Badge tone="green" dot>{mapped.valid.length} ready to import</Badge>{mapped.dupes > 0 && <Badge tone="amber">{mapped.dupes} duplicates inside the file</Badge>}{mapped.invalid.length > 0 && <Badge tone="red">{mapped.invalid.length} skipped</Badge>}</div>
            {!!mapped.recognised.length && <div className="mt-2 text-xs text-slate-500">Columns used: {mapped.recognised.join(', ')}{mapped.ignored.length ? ` · ignored: ${mapped.ignored.join(', ')}` : ''}</div>}
            {mapped.invalid.slice(0, 4).map((x) => <div key={x.line} className="mt-1 text-xs text-red-600">Row {x.line}{x.name ? ` (${x.name})` : ''}: {x.reason}</div>)}
          </div>)}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label hint="required">Tag for this import</Label><Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. LinkedIn – Dec batch 1" /></div>
          <div><Label hint="optional">Source</Label><Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Where these candidates came from" /></div>
        </div>
        <p className="text-xs text-slate-500">People already in the CRM (matched by email, LinkedIn or phone) are not duplicated: they get this tag and any blank details are filled in.</p>
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          {m.isPending && <span className="mr-auto text-xs text-slate-500">{done} of {mapped.valid.length} done…</span>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={m.isPending} disabled={!mapped.valid.length || !tag.trim()} onClick={() => m.mutate()}>Import {mapped.valid.length || ''}</Button>
        </div>
      </div>
    </Modal>
  )
}
