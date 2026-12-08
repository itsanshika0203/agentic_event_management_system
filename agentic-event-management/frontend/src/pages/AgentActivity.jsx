import { ChevronDown, ChevronRight, FileText, Search, Trash2, Upload } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Badge, DataTable, EmptyState, ErrorState, PageHeader, PageLoader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { fmtDateTime } from '../lib/format'
import { useAsync } from '../lib/useAsync'

const Json = ({ v }) => <pre className="max-h-48 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(v, null, 2)}</pre>

function Runs() {
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState(null)
  const { data, error, loading, reload } = useAsync(() => api('/api/admin/agent-runs', { params: { status, limit: 100 } }), [status])
  return (
    <>
      <div className="mb-4 flex gap-2">
        <select className="input !w-44" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All runs</option><option value="SUCCESS">Success</option><option value="ERROR">Errors</option></select>
        <button className="btn btn-secondary" onClick={reload}>Refresh</button>
      </div>
      {loading ? <PageLoader /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState title="No agent runs yet" hint="Runs appear here after someone uses the AI assistant." /> : (
        <DataTable>
          <thead><tr><th className="th" /><th className="th">Time</th><th className="th">User</th><th className="th">Request</th><th className="th">Intent</th><th className="th">Tools</th><th className="th">Latency</th><th className="th">Status</th></tr></thead>
          <tbody>{data.map((r) => (
            <Fragment key={r.id}>
              <tr className="cursor-pointer hover:bg-brand-50/40" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <td className="td w-8">{open === r.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
                <td className="td whitespace-nowrap">{fmtDateTime(r.created_at)}</td><td className="td">{r.user_name}</td>
                <td className="td max-w-xs truncate">{r.request}</td><td className="td font-mono text-xs">{r.intent}</td>
                <td className="td">{r.tool_calls.map((t) => t.name).join(' → ') || '—'}</td>
                <td className="td whitespace-nowrap">{r.latency_ms ?? '—'} ms</td><td className="td"><Badge tone={r.status}>{r.status.toLowerCase()}</Badge></td>
              </tr>
              {open === r.id && (
                <tr><td colSpan={8} className="bg-brand-50/40 px-6 py-4">
                  <p className="text-xs font-semibold text-slate-500">Run {r.id} · provider: {r.provider}</p>
                  <p className="mb-3 mt-1 whitespace-pre-line text-sm"><b>Final response:</b> {r.final_response}</p>
                  {r.error && <p className="mb-3 text-sm text-red-700">Error: {r.error}</p>}
                  <div className="space-y-3">{r.tool_calls.map((t) => (
                    <div key={t.sequence} className="rounded-lg border border-brand-100 bg-white p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm"><span className="font-bold">{t.sequence}. {t.name}()</span><Badge tone={t.status}>{t.status.toLowerCase().replace('_', ' ')}</Badge><span className="text-xs text-slate-500">{t.latency_ms} ms</span></div>
                      <div className="grid gap-3 md:grid-cols-2"><div><p className="mb-1 text-xs font-semibold text-slate-500">Input</p><Json v={t.input} /></div><div><p className="mb-1 text-xs font-semibold text-slate-500">Output</p><Json v={t.output} /></div></div>
                    </div>))}</div>
                </td></tr>)}
            </Fragment>))}</tbody>
        </DataTable>)}
    </>
  )
}

function Knowledge() {
  const { data, error, loading, reload } = useAsync(() => api('/api/knowledge/documents'), [])
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState(null)
  const file = useRef()

  async function upload(e) {
    const f = e.target.files[0]; if (!f) return
    const form = new FormData(); form.append('file', f); setBusy(true)
    try { await api('/api/knowledge/documents', { method: 'POST', form }); toast.success(`${f.name} indexed`); reload() } catch (err) { toast.error(err.message) } finally { setBusy(false); file.current.value = '' }
  }
  async function remove(d) {
    try { await api(`/api/knowledge/documents/${d.id}`, { method: 'DELETE' }); toast.success('Document removed'); reload() } catch (err) { toast.error(err.message) }
  }
  async function test(e) {
    e.preventDefault()
    try { setHits(await api('/api/knowledge/search', { method: 'POST', body: { query: q } })) } catch (err) { toast.error(err.message) }
  }
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-slate-500">Documents the assistant may quote. Upload PDF, TXT or MD files.</p>
        <button className="btn btn-primary" disabled={busy} onClick={() => file.current.click()}>{busy ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />}Upload document</button>
        <input ref={file} type="file" accept=".pdf,.txt,.md" className="hidden" onChange={upload} />
      </div>
      {loading ? <PageLoader /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.map((d) => (
          <div key={d.id} className="card flex items-start gap-3 p-4">
            <FileText className="mt-0.5 h-5 w-5 text-brand-500" />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{d.title}</p><p className="truncate text-xs text-slate-500">{d.filename} · {d.chunk_count} chunks</p><p className="text-xs text-slate-400">{d.embedding_model}</p></div>
            <button className="text-slate-400 hover:text-red-600" aria-label={`Remove ${d.filename}`} onClick={() => remove(d)}><Trash2 className="h-4 w-4" /></button>
          </div>))}</div>)}
      <form onSubmit={test} className="card mt-6 p-5">
        <h3 className="mb-2 font-bold">Test retrieval</h3>
        <div className="flex gap-2"><input className="input" placeholder="Ask a policy question" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-secondary"><Search className="h-4 w-4" />Search</button></div>
        {hits && (hits.length === 0 ? <p className="mt-3 text-sm text-slate-500">No passages above the similarity threshold. The assistant would say the policy is not covered.</p> :
          <ul className="mt-3 space-y-2">{hits.map((h) => <li key={h.chunk_index + h.document} className="rounded-lg bg-brand-50 p-3 text-sm"><p className="text-xs font-semibold text-brand-700">{h.document} · score {h.score}</p>{h.content}</li>)}</ul>)}
      </form>
    </>
  )
}

export default function AgentActivity() {
  const [tab, setTab] = useState('runs')
  return (
    <>
      <PageHeader title="Agent activity" subtitle="Every agent run, tool call, latency and error. Plus the knowledge base behind policy answers." />
      <div className="mb-4 inline-flex rounded-lg bg-brand-100/60 p-1" role="tablist">
        {[['runs', 'Agent runs'], ['kb', 'Knowledge base']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-white shadow-sm' : 'text-brand-800'}`}>{l}</button>))}
      </div>
      {tab === 'runs' ? <Runs /> : <Knowledge />}
    </>
  )
}
