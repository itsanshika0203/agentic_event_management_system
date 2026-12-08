import { Activity, Bot, Building2, CalendarClock, CalendarDays, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ErrorState, PageHeader, PageLoader, Progress, StatCard } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDateTime } from '../lib/format'
import { useAsync } from '../lib/useAsync'

const label = (a) => a.action.replace('.', ' ').replace('_', ' ')

export default function Dashboard() {
  const { user, isAdmin } = useAuth()
  const { data, error, loading, reload } = useAsync(() => api('/api/dashboard/stats'), [])
  if (loading) return <PageLoader />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const d = data
  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} subtitle="Live overview of events, registrations and agent activity."
        actions={<Link to="/ai-assistant" className="btn btn-primary"><Bot className="h-4 w-4" />Ask the assistant</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={CalendarDays} label="Total events" value={d.total_events} />
        <StatCard icon={CalendarClock} label="Upcoming events" value={d.upcoming_events} />
        <StatCard icon={Ticket} label="Confirmed registrations" value={d.total_registrations} />
        <StatCard icon={Building2} label="Available venues" value={d.available_venues} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2" aria-label="Registration statistics">
          <h2 className="font-bold">Registrations, last 14 days</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <AreaChart data={d.registration_trend} margin={{ left: -20, right: 8 }}>
                <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2457DC" stopOpacity={0.3} /><stop offset="100%" stopColor="#2457DC" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#DBE8FE" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={1} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip /><Area type="monotone" dataKey="registrations" stroke="#2457DC" strokeWidth={2} fill="url(#g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5" aria-label="Event statistics">
          <h2 className="font-bold">Events by category</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <BarChart data={d.events_by_category} layout="vertical" margin={{ left: 10, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DBE8FE" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="category" width={80} tick={{ fontSize: 11 }} />
                <Tooltip /><Bar dataKey="events" fill="#3B73F0" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-bold">Seats filled</h2>
          <div className="mt-4 space-y-4">
            {d.event_fill.length === 0 && <p className="text-sm text-slate-500">No scheduled events yet.</p>}
            {d.event_fill.map((e) => (
              <div key={e.event}>
                <div className="mb-1 flex justify-between text-sm"><span className="truncate pr-2 font-semibold">{e.event}</span><span className="text-slate-500">{e.registered}/{e.capacity}</span></div>
                <Progress value={e.registered} max={e.capacity} />
              </div>
            ))}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-bold">Recent activity</h2>
          <ul className="mt-3 divide-y divide-brand-100/60">
            {d.recent_activities.length === 0 && <li className="py-3 text-sm text-slate-500">Nothing yet.</li>}
            {d.recent_activities.map((a) => (
              <li key={a.id} className="flex items-start gap-3 py-2.5 text-sm">
                <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${a.source === 'agent' ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600'}`}>
                  {a.source === 'agent' ? <Bot className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0"><p className="font-semibold capitalize">{label(a)} <span className="font-normal text-slate-500">#{a.entity_id}</span></p>
                  <p className="text-xs text-slate-500">{a.user} · {fmtDateTime(a.created_at)}</p></div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {isAdmin && d.agent && (
        <section className="card mt-6 p-5" aria-label="Agent activity">
          <div className="flex items-center justify-between"><h2 className="font-bold">Agent activity</h2><Link className="text-sm font-semibold text-brand-700 hover:underline" to="/admin/agent-activity">Open logs</Link></div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div><p className="text-sm text-slate-500">Agent runs</p><p className="text-2xl font-extrabold">{d.agent.runs}</p></div>
            <div><p className="text-sm text-slate-500">Errors</p><p className="text-2xl font-extrabold">{d.agent.errors}</p></div>
            <div><p className="text-sm text-slate-500">Average latency</p><p className="text-2xl font-extrabold">{d.agent.avg_latency_ms} ms</p></div>
          </div>
          {d.agent.tool_usage.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {d.agent.tool_usage.map((t) => <span key={t.tool} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">{t.tool} · {t.calls}</span>)}
            </div>
          )}
        </section>
      )}
    </>
  )
}
