import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { Badge, ConfirmDialog, DataTable, EmptyState, ErrorState, PageHeader, PageLoader } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDateTime } from '../lib/format'
import { useAsync } from '../lib/useAsync'

export default function Registrations() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState('mine')
  const mine = useAsync(() => api('/api/registrations/me'), [])
  const all = useAsync(() => (isAdmin ? api('/api/registrations') : Promise.resolve([])), [isAdmin])
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const view = tab === 'mine' ? mine : all

  async function cancel() {
    setBusy(true)
    try { await api(`/api/events/${target.event_id}/register`, { method: 'DELETE' }); toast.success('Registration cancelled'); setTarget(null); mine.reload(); all.reload() }
    catch (e) { toast.error(e.message); setTarget(null) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Registrations" subtitle={tab === 'mine' ? 'Events you have registered for.' : 'Most recent registrations across all events.'} />
      {isAdmin && (
        <div className="mb-4 inline-flex rounded-lg bg-brand-100/60 p-1" role="tablist">
          {[['mine', 'My registrations'], ['all', 'All participants']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-white shadow-sm' : 'text-brand-800'}`}>{l}</button>))}
        </div>
      )}
      {view.loading ? <PageLoader /> : view.error ? <ErrorState error={view.error} onRetry={view.reload} /> : view.data.length === 0 ? (
        <EmptyState title="No registrations yet" hint="Browse events and register, or ask the AI assistant." action={<Link to="/events" className="btn btn-primary mt-2">Browse events</Link>} />
      ) : (
        <DataTable>
          <thead><tr><th className="th">Confirmation</th><th className="th">Event</th>{tab === 'all' && <th className="th">Participant</th>}<th className="th">When</th><th className="th">Venue</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>{view.data.map((r) => (
            <tr key={r.id}>
              <td className="td font-mono text-xs">#{r.id}</td>
              <td className="td"><Link className="font-semibold text-brand-700 hover:underline" to={`/events/${r.event_id}`}>{r.event_title}</Link></td>
              {tab === 'all' && <td className="td">{r.user_name}<div className="text-xs text-slate-500">{r.user_email}</div></td>}
              <td className="td whitespace-nowrap">{fmtDateTime(r.event_start)}</td>
              <td className="td">{r.venue_name}</td>
              <td className="td"><Badge tone={r.status}>{r.status.toLowerCase()}</Badge></td>
              <td className="td text-right">{tab === 'mine' && r.status === 'CONFIRMED' && r.event_status === 'SCHEDULED' &&
                <button className="btn btn-danger !py-1" onClick={() => setTarget(r)}>Cancel</button>}</td>
            </tr>))}</tbody>
        </DataTable>
      )}
      <ConfirmDialog open={!!target} title="Cancel registration?" danger busy={busy} confirmLabel="Cancel registration"
        message={`You will lose your seat for “${target?.event_title}”.`} onClose={() => setTarget(null)} onConfirm={cancel} />
    </>
  )
}
