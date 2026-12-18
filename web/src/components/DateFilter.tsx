import { cx } from '../lib/util'

export interface DateRange { preset: '' | 'today' | '7' | '30' | '90' | 'custom'; from: string; to: string }
export const ANY_DATE: DateRange = { preset: '', from: '', to: '' }

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return day(d) }

export const isDateSet = (r: DateRange) => r.preset === 'custom' ? !!(r.from || r.to) : !!r.preset

// Both ends are inclusive, compared as calendar days in the viewer's time zone.
export function inDateRange(iso: string | null | undefined, r: DateRange) {
  if (!isDateSet(r)) return true
  if (!iso) return false
  const d = day(new Date(iso))
  if (r.preset === 'custom') return (!r.from || d >= r.from) && (!r.to || d <= r.to)
  return d >= daysAgo(r.preset === 'today' ? 0 : Number(r.preset) - 1)
}

// The same range as timestamps, for filtering in the database: from the first day's midnight up to, not including, the day after the last.
export function dateBounds(r: DateRange): { from?: string; before?: string } {
  if (!isDateSet(r)) return {}
  const at = (d: string, plus = 0) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + plus); return x.toISOString() }
  if (r.preset === 'custom') return { from: r.from ? at(r.from) : undefined, before: r.to ? at(r.to, 1) : undefined }
  return { from: at(daysAgo(r.preset === 'today' ? 0 : Number(r.preset) - 1)) }
}

export default function DateFilter({ value, onChange, label = 'Date added' }: { value: DateRange; onChange: (v: DateRange) => void; label?: string }) {
  const box = cx('h-8 rounded-lg border py-0 text-[13px] font-medium', isDateSet(value) ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600')
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select aria-label={label} value={value.preset} onChange={(e) => onChange({ ...ANY_DATE, preset: e.target.value as DateRange['preset'] })} className={cx(box, 'pl-3 pr-7')}>
        <option value="">{label}: any</option>
        <option value="today">{label}: today</option>
        <option value="7">{label}: last 7 days</option>
        <option value="30">{label}: last 30 days</option>
        <option value="90">{label}: last 90 days</option>
        <option value="custom">{label}: custom range</option>
      </select>
      {value.preset === 'custom' && (
        <>
          <input type="date" aria-label={`${label} from`} value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className={cx(box, 'px-2')} />
          <span className="text-[13px] text-slate-400">to</span>
          <input type="date" aria-label={`${label} to`} value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className={cx(box, 'px-2')} />
        </>
      )}
    </div>
  )
}
