import { ArrowLeft, CalendarDays, MapPin, Pencil, Users, XCircle } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useParams } from 'react-router-dom'
import { Badge, ConfirmDialog, DataTable, ErrorState, PageLoader, Progress, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDateTime, fmtRange } from '../lib/format'
import { useAsync } from '../lib/useAsync'

export default function EventDetails() {
  const { id } = useParams()
  const { isAdmin } = useAuth()
  const { data: e, error, loading, reload } = useAsync(() => api(`/api/events/${id}`), [id])
  const regs = useAsync(() => (isAdmin ? api(`/api/events/${id}/registrations`) : Promise.resolve([])), [id, isAdmin])
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)

  async function act(fn, ok) {
    setBusy(true)
    try { const r = await fn(); toast.success(ok(r)); setDialog(null); await reload(); regs.reload() }
    catch (err) { toast.error(err.message); setDialog(null) } finally { setBusy(false) }
  }

  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const open = e.status === 'SCHEDULED'
  const full = e.spots_left === 0

  return (
    <>
      <Link to="/events" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="h-4 w-4" />All events</Link>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">{e.category}</span>
            <Badge tone={e.status}>{e.status.charAt(0) + e.status.slice(1).toLowerCase()}</Badge>
            {e.is_registered && <Badge tone="CONFIRMED">You are registered</Badge>}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{e.title}</h1>
          <p className="mt-3 whitespace-pre-line text-slate-600">{e.description || 'No description provided.'}</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="flex gap-3"><CalendarDays className="h-5 w-5 text-brand-500" /><div><dt className="text-xs font-semibold text-slate-500">When</dt><dd className="text-sm font-semibold">{fmtRange(e.start_time, e.end_time)}</dd></div></div>
            <div className="flex gap-3"><MapPin className="h-5 w-5 text-brand-500" /><div><dt className="text-xs font-semibold text-slate-500">Where</dt><dd className="text-sm font-semibold">{e.venue_name}</dd><dd className="text-xs text-slate-500">{e.venue_location}</dd></div></div>
          </dl>
        </div>
        <aside className="card h-fit p-6">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-500"><Users className="h-4 w-4" />Seats</div>
          <p className="text-3xl font-extrabold">{e.registered_count}<span className="text-lg font-semibold text-slate-400"> / {e.capacity}</span></p>
          <div className="my-3"><Progress value={e.registered_count} max={e.capacity} /></div>
          <p className="mb-5 text-sm text-slate-500">{full ? 'This event is full.' : `${e.spots_left} seats left`}</p>
          {e.is_registered ? (
            <button className="btn btn-danger w-full" disabled={!open || busy} onClick={() => setDialog('unregister')}>Cancel my registration</button>
          ) : (
            <button className="btn btn-primary w-full" disabled={!open || full || busy}
              onClick={() => act(() => api(`/api/events/${id}/register`, { method: 'POST' }), (r) => r.message)}>
              {busy && <Spinner className="h-4 w-4" />}{!open ? 'Registration closed' : full ? 'Event full' : 'Register'}
            </button>
          )}
          {isAdmin && open && (
            <div className="mt-4 flex gap-2 border-t border-brand-100 pt-4">
              <Link to={`/events/${id}/edit`} className="btn btn-secondary flex-1"><Pencil className="h-4 w-4" />Edit</Link>
              <button className="btn btn-danger flex-1" onClick={() => setDialog('cancelEvent')}><XCircle className="h-4 w-4" />Cancel event</button>
            </div>
          )}
        </aside>
      </div>

      {isAdmin && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">Participants</h2>
          {regs.loading ? <PageLoader /> : (regs.data || []).length === 0 ? <p className="card p-6 text-sm text-slate-500">No one has registered yet.</p> : (
            <DataTable>
              <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Status</th><th className="th">Registered</th></tr></thead>
              <tbody>{regs.data.map((r) => (
                <tr key={r.id}><td className="td font-semibold">{r.user_name}</td><td className="td">{r.user_email}</td>
                  <td className="td"><Badge tone={r.status}>{r.status.toLowerCase()}</Badge></td><td className="td">{fmtDateTime(r.registered_at)}</td></tr>))}</tbody>
            </DataTable>
          )}
        </section>
      )}

      <ConfirmDialog open={dialog === 'unregister'} title="Cancel your registration?" danger busy={busy} confirmLabel="Cancel registration"
        message="Your seat will be released immediately. You can register again later if seats remain."
        onClose={() => setDialog(null)} onConfirm={() => act(() => api(`/api/events/${id}/register`, { method: 'DELETE' }), (r) => r.message)} />
      <ConfirmDialog open={dialog === 'cancelEvent'} title="Cancel this event?" danger busy={busy} confirmLabel="Cancel event"
        message={`This cancels the event and releases all ${e.registered_count} confirmed registrations. This cannot be undone.`}
        onClose={() => setDialog(null)} onConfirm={() => act(() => api(`/api/events/${id}`, { method: 'DELETE' }), () => 'Event cancelled')} />
    </>
  )
}
