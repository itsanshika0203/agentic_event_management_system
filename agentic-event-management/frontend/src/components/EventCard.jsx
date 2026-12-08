import { CalendarDays, MapPin, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fmtRange } from '../lib/format'
import { Badge, Progress } from './ui'

export default function EventCard({ event: e }) {
  const full = e.spots_left === 0
  return (
    <Link to={`/events/${e.id}`} className="card flex flex-col p-5 transition-shadow hover:shadow-lg focus-visible:outline">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">{e.category}</span>
        <div className="flex gap-1.5">
          {e.is_registered && <Badge tone="CONFIRMED">Registered</Badge>}
          <Badge tone={e.status}>{e.status.charAt(0) + e.status.slice(1).toLowerCase()}</Badge>
        </div>
      </div>
      <h3 className="text-base font-bold leading-snug">{e.title}</h3>
      <p className="mt-1 line-clamp-2 text-sm text-slate-500">{e.description}</p>
      <dl className="mt-4 space-y-1.5 text-sm text-slate-600">
        <div className="flex gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /><dd>{fmtRange(e.start_time, e.end_time)}</dd></div>
        <div className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /><dd>{e.venue_name}</dd></div>
        <div className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /><dd>{full ? 'Full' : `${e.spots_left} of ${e.capacity} seats left`}</dd></div>
      </dl>
      <div className="mt-4"><Progress value={e.registered_count} max={e.capacity} /></div>
    </Link>
  )
}
