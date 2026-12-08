import { useState } from 'react'
import toast from 'react-hot-toast'
import { Badge, Field, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDate } from '../lib/format'

export default function Profile() {
  const { user, setUser } = useAuth()
  const [name, setName] = useState(user.name)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault(); setBusy(true)
    try {
      const body = { name }; if (password) body.password = password
      setUser(await api('/api/users/me', { method: 'PUT', body })); setPassword(''); toast.success('Profile saved')
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="Your profile" />
      <div className="grid max-w-3xl gap-6 md:grid-cols-[2fr_1fr]">
        <form onSubmit={save} className="card space-y-4 p-6">
          <Field label="Full name" htmlFor="n"><input id="n" className="input" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Email" htmlFor="e"><input id="e" className="input bg-slate-50" value={user.email} disabled /></Field>
          <Field label="New password" htmlFor="p" hint="Leave blank to keep your current password"><input id="p" type="password" minLength={8} className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
          <button className="btn btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Save changes</button>
        </form>
        <div className="card h-fit space-y-3 p-6 text-sm">
          <div><p className="text-xs font-semibold text-slate-500">Role</p><Badge tone={user.role}>{user.role}</Badge></div>
          <div><p className="text-xs font-semibold text-slate-500">Member since</p><p className="font-semibold">{fmtDate(user.created_at)}</p></div>
        </div>
      </div>
    </>
  )
}
