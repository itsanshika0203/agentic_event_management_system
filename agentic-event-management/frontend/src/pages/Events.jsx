import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import EventCard from '../components/EventCard'
import { EmptyState, ErrorState, PageHeader, PageLoader } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useAsync, useDebounced } from '../lib/useAsync'

export default function Events() {
  const { isAdmin } = useAuth()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [upcoming, setUpcoming] = useState(false)
  const [from, setFrom] = useState('')
  const dq = useDebounced(q)
  const cats = useAsync(() => api('/api/events/categories'), [])
  const { data, error, loading, reload } = useAsync(
    () => api('/api/events', { params: { q: dq, category, status, upcoming_only: upcoming || undefined, date_from: from, limit: 100 } }),
    [dq, category, status, upcoming, from])

  return (
    <>
      <PageHeader title="Events" subtitle="Search, filter and register for upcoming events."
        actions={isAdmin && <Link to="/events/new" className="btn btn-primary"><Plus className="h-4 w-4" />Create event</Link>} />
      <div className="card mb-6 grid gap-3 p-4 md:grid-cols-[1fr_auto_auto_auto_auto]">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className="input pl-9" placeholder="Search by title, topic or description" aria-label="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>{(cats.data || []).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option><option value="SCHEDULED">Scheduled</option><option value="CANCELLED">Cancelled</option><option value="COMPLETED">Completed</option>
        </select>
        <input type="date" className="input" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} />Upcoming only</label>
      </div>
      {loading ? <PageLoader /> : error ? <ErrorState error={error} onRetry={reload} /> :
        data.items.length === 0 ? <EmptyState title="No events match your filters" hint="Try a different keyword or clear the filters." /> : (
          <>
            <p className="mb-3 text-sm text-slate-500">{data.total} event{data.total !== 1 && 's'}</p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((e) => <EventCard key={e.id} event={e} />)}</div>
          </>
        )}
    </>
  )
}
