import { CheckCircle2, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate, useParams } from 'react-router-dom'
import { ErrorState, Field, PageHeader, PageLoader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { toLocalInput } from '../lib/format'
import { useAsync, useDebounced } from '../lib/useAsync'

const empty = { title: '', description: '', category: 'Workshop', start_time: '', end_time: '', venue_id: '', capacity: 30 }

export default function EventForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  const nav = useNavigate()
  const venues = useAsync(() => api('/api/venues'), [])
  const existing = useAsync(() => (editing ? api(`/api/events/${id}`) : Promise.resolve(null)), [id])
  const [f, setF] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [avail, setAvail] = useState(null)

  useEffect(() => {
    const e = existing.data
    if (e) setF({ title: e.title, description: e.description, category: e.category, venue_id: String(e.venue_id), capacity: e.capacity,
      start_time: toLocalInput(e.start_time), end_time: toLocalInput(e.end_time) })
  }, [existing.data])

  const key = useDebounced(`${f.venue_id}|${f.start_time}|${f.end_time}`, 400)
  useEffect(() => {
    if (!f.venue_id || !f.start_time || !f.end_time || f.end_time <= f.start_time) { setAvail(null); return }
    api(`/api/venues/${f.venue_id}/availability`, { params: { start: f.start_time, end: f.end_time, exclude_event_id: editing ? id : undefined } })
      .then(setAvail).catch(() => setAvail(null))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const venue = (venues.data || []).find((v) => String(v.id) === f.venue_id)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    const body = { ...f, venue_id: Number(f.venue_id), capacity: Number(f.capacity) }
    try {
      const saved = editing ? await api(`/api/events/${id}`, { method: 'PUT', body }) : await api('/api/events', { method: 'POST', body })
      toast.success(editing ? 'Event updated' : 'Event created'); nav(`/events/${saved.id}`)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  if (venues.loading || existing.loading) return <PageLoader />
  if (venues.error || existing.error) return <ErrorState error={venues.error || existing.error} />

  return (
    <>
      <PageHeader title={editing ? 'Edit event' : 'Create event'} subtitle="Venue conflicts are checked as you pick the time." />
      <form onSubmit={submit} className="card grid max-w-3xl gap-5 p-6 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Title" htmlFor="title"><input id="title" required minLength={3} className="input" value={f.title} onChange={set('title')} /></Field></div>
        <div className="sm:col-span-2"><Field label="Description" htmlFor="desc"><textarea id="desc" rows={4} className="input" value={f.description} onChange={set('description')} /></Field></div>
        <Field label="Category" htmlFor="cat"><input id="cat" list="cats" className="input" value={f.category} onChange={set('category')} />
          <datalist id="cats">{['Workshop', 'Seminar', 'Webinar', 'Meetup', 'Conference', 'Hackathon'].map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Venue" htmlFor="venue">
          <select id="venue" required className="input" value={f.venue_id} onChange={set('venue_id')}>
            <option value="">Select a venue</option>{venues.data.map((v) => <option key={v.id} value={v.id}>{v.name} (capacity {v.capacity})</option>)}
          </select>
        </Field>
        <Field label="Starts" htmlFor="start"><input id="start" type="datetime-local" required className="input" value={f.start_time} onChange={set('start_time')} /></Field>
        <Field label="Ends" htmlFor="end"><input id="end" type="datetime-local" required className="input" value={f.end_time} onChange={set('end_time')} /></Field>
        <Field label="Capacity" htmlFor="cap" hint={venue ? `Venue holds up to ${venue.capacity}` : undefined}>
          <input id="cap" type="number" required min={1} max={venue?.capacity} className="input" value={f.capacity} onChange={set('capacity')} /></Field>
        <div className="flex items-end">
          {avail && (avail.available
            ? <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-5 w-5" />Venue is free at this time</p>
            : <p className="flex items-center gap-2 text-sm font-semibold text-red-700"><TriangleAlert className="h-5 w-5" />Booked: {avail.conflicts[0]?.title || 'venue unavailable'}</p>)}
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
        <div className="flex gap-2 sm:col-span-2">
          <button className="btn btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}{editing ? 'Save changes' : 'Create event'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => nav(-1)}>Cancel</button>
        </div>
      </form>
    </>
  )
}
