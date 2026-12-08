import { MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useAsync } from '../lib/useAsync'

const blank = { name: '', location: '', capacity: 50, description: '' }

export default function Venues() {
  const { isAdmin } = useAuth()
  const { data, error, loading, reload } = useAsync(() => api('/api/venues', { params: { include_inactive: isAdmin } }), [isAdmin])
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const body = { name: form.name, location: form.location, capacity: Number(form.capacity), description: form.description || null }
    try {
      if (form.id) await api(`/api/venues/${form.id}`, { method: 'PUT', body })
      else await api('/api/venues', { method: 'POST', body })
      toast.success(form.id ? 'Venue updated' : 'Venue added'); setForm(null); reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  async function remove() {
    setBusy(true)
    try { await api(`/api/venues/${del.id}`, { method: 'DELETE' }); toast.success('Venue deleted'); setDel(null); reload() }
    catch (e) { toast.error(e.message); setDel(null) } finally { setBusy(false) }
  }
  async function toggle(v) {
    try { await api(`/api/venues/${v.id}`, { method: 'PUT', body: { is_active: !v.is_active } }); reload() } catch (e) { toast.error(e.message) }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return (
    <>
      <PageHeader title="Venues" subtitle="Locations and capacities available for events."
        actions={isAdmin && <button className="btn btn-primary" onClick={() => setForm(blank)}><Plus className="h-4 w-4" />Add venue</button>} />
      {loading ? <PageLoader /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState title="No venues yet" hint="Add a venue before creating events." /> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((v) => (
            <div key={v.id} className={`card p-5 ${v.is_active ? '' : 'opacity-60'}`}>
              <h3 className="font-bold">{v.name} {!v.is_active && <span className="text-xs font-semibold text-slate-500">(inactive)</span>}</h3>
              <p className="mt-2 flex gap-2 text-sm text-slate-600"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />{v.location}</p>
              <p className="mt-1 flex gap-2 text-sm text-slate-600"><Users className="h-4 w-4 shrink-0 text-brand-500" />Up to {v.capacity} people</p>
              {v.description && <p className="mt-2 text-sm text-slate-500">{v.description}</p>}
              {isAdmin && (
                <div className="mt-4 flex gap-2 border-t border-brand-100 pt-3">
                  <button className="btn btn-secondary flex-1" onClick={() => setForm({ ...v, description: v.description || '' })}><Pencil className="h-4 w-4" />Edit</button>
                  <button className="btn btn-secondary" onClick={() => toggle(v)}>{v.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button className="btn btn-danger" aria-label={`Delete ${v.name}`} onClick={() => setDel(v)}><Trash2 className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <Modal open={!!form} title={form?.id ? 'Edit venue' : 'Add venue'} onClose={() => setForm(null)}
        footer={<><button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy || !form?.name || !form?.location}>{busy && <Spinner className="h-4 w-4" />}Save venue</button></>}>
        {form && <div className="space-y-4">
          <Field label="Name" htmlFor="vn"><input id="vn" className="input" value={form.name} onChange={set('name')} /></Field>
          <Field label="Location" htmlFor="vl"><input id="vl" className="input" value={form.location} onChange={set('location')} /></Field>
          <Field label="Capacity" htmlFor="vc"><input id="vc" type="number" min={1} className="input" value={form.capacity} onChange={set('capacity')} /></Field>
          <Field label="Description" htmlFor="vd"><textarea id="vd" rows={3} className="input" value={form.description} onChange={set('description')} /></Field>
        </div>}
      </Modal>
      <ConfirmDialog open={!!del} title="Delete this venue?" danger busy={busy} confirmLabel="Delete venue"
        message={`Delete “${del?.name}”? Venues that already have events cannot be deleted. Deactivate them instead.`} onClose={() => setDel(null)} onConfirm={remove} />
    </>
  )
}
