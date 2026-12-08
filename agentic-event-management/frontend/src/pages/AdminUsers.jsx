import toast from 'react-hot-toast'
import { Badge, DataTable, ErrorState, PageHeader, PageLoader } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

export default function AdminUsers() {
  const { user: me } = useAuth()
  const { data, error, loading, reload } = useAsync(() => api('/api/users'), [])
  async function patch(u, body) {
    try { await api(`/api/users/${u.id}`, { method: 'PATCH', body }); toast.success('User updated'); reload() } catch (e) { toast.error(e.message) }
  }
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  return (
    <>
      <PageHeader title="User management" subtitle={`${data.length} accounts. Change roles or deactivate access.`} />
      <DataTable>
        <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Status</th><th className="th">Joined</th><th className="th" /></tr></thead>
        <tbody>{data.map((u) => (
          <tr key={u.id}>
            <td className="td font-semibold">{u.name}{u.id === me.id && <span className="ml-2 text-xs text-slate-500">(you)</span>}</td>
            <td className="td">{u.email}</td>
            <td className="td"><select className="input !w-28 !py-1" aria-label={`Role for ${u.name}`} value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value })}>
              <option>USER</option><option>ADMIN</option></select></td>
            <td className="td"><Badge tone={u.is_active ? 'CONFIRMED' : 'CANCELLED'}>{u.is_active ? 'active' : 'deactivated'}</Badge></td>
            <td className="td">{fmtDate(u.created_at)}</td>
            <td className="td text-right">{u.id !== me.id && <button className="btn btn-secondary !py-1" onClick={() => patch(u, { is_active: !u.is_active })}>{u.is_active ? 'Deactivate' : 'Reactivate'}</button>}</td>
          </tr>))}</tbody>
      </DataTable>
    </>
  )
}
