import { Star } from 'lucide-react'
import { useHotlist, useToggleHot } from '../lib/api'
import { cx } from '../lib/util'

// Star toggle: puts a candidate on (or takes them off) the signed-in user's own hotlist.
export default function HotStar({ id, className, label }: { id: string; className?: string; label?: boolean }) {
  const hot = useHotlist(); const toggle = useToggleHot()
  const on = !!hot.data?.some((h) => h.candidate_id === id)
  return (
    <button type="button" disabled={toggle.isPending || hot.isLoading} aria-pressed={on} title={on ? 'On your hotlist: click to remove' : 'Add to your hotlist'}
      onClick={(e) => { e.stopPropagation(); toggle.mutate({ id, on: !on }) }}
      className={cx('inline-flex items-center gap-1.5 rounded-md p-1 transition', on ? 'text-amber-500 hover:text-amber-600' : 'text-slate-300 hover:text-amber-500', className)}>
      <Star className="h-4 w-4" fill={on ? 'currentColor' : 'none'} />{label && <span className="text-sm font-medium">{on ? 'Hotlisted' : 'Hotlist'}</span>}
    </button>
  )
}
