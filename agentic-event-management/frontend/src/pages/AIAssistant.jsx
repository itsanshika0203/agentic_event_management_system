import { AlertTriangle, Bot, CheckCircle2, Clock, History, MessageSquarePlus, Send, Sparkles, Trash2, Wrench, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDateTime } from '../lib/format'

const SUGGESTIONS = [
  'Find an AI workshop this weekend',
  'Register me for this workshop',
  'What is the cancellation policy?',
  'Show my registrations',
]
const ADMIN_SUGGESTION = "Create an event titled 'Intro to LLM Agents' on 2026-12-12 at 10:00 for 2 hours at Innovation Lab with capacity 30"

const bold = (text) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))

function Rich({ text }) {
  const blocks = []
  let list = []
  const flush = () => { if (list.length) { blocks.push(<ul key={`l${blocks.length}`} className="my-1 list-disc space-y-1 pl-5">{list}</ul>); list = [] } }
  text.split('\n').forEach((line, i) => {
    if (line.startsWith('- ')) list.push(<li key={i}>{bold(line.slice(2))}</li>)
    else { flush(); if (line.trim()) blocks.push(<p key={i} className="my-1">{bold(line)}</p>) }
  })
  flush()
  return <>{blocks}</>
}

function ToolTrace({ tools }) {
  if (!tools?.length) return null
  return (
    <ol className="mt-3 space-y-1.5 border-l-2 border-brand-200 pl-3" aria-label="Tool execution">
      {tools.map((t, i) => {
        const tone = t.status === 'SUCCESS' ? 'text-emerald-700' : t.status === 'ERROR' ? 'text-red-700' : 'text-amber-700'
        const Icon = t.status === 'SUCCESS' ? CheckCircle2 : t.status === 'ERROR' ? AlertTriangle : Clock
        return (
          <li key={i} className="flex flex-wrap items-center gap-x-2 text-xs">
            <Icon className={`h-3.5 w-3.5 ${tone}`} />
            <code className="rounded bg-brand-50 px-1.5 py-0.5 font-semibold text-brand-800">{t.name}()</code>
            <span className={tone}>{t.summary}</span>
            {t.latency_ms != null && <span className="text-slate-400">{t.latency_ms} ms</span>}
          </li>
        )
      })}
    </ol>
  )
}

function Thinking() {
  return (
    <div className="flex items-start gap-3" role="status" aria-live="polite">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-white"><Bot className="h-4 w-4" /></span>
      <div className="rounded-2xl rounded-tl-sm border border-brand-100 bg-white px-4 py-3 text-sm text-slate-500">
        <span className="mr-2">Working on it: choosing tools and checking results</span>
        <span className="inline-flex gap-0.5"><i className="dot">●</i><i className="dot">●</i><i className="dot">●</i></span>
      </div>
    </div>
  )
}

export default function AIAssistant() {
  const { isAdmin } = useAuth()
  const [sessionId, setSessionId] = useState(null)
  const [messages, setMessages] = useState([])
  const [sessions, setSessions] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const endRef = useRef()
  const inputRef = useRef()

  const loadSessions = () => api('/api/chat/sessions').then(setSessions).catch(() => {})
  useEffect(() => { loadSessions() }, [])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, busy])

  async function send(text) {
    const message = (text ?? input).trim()
    if (!message || busy) return
    setInput(''); setBusy(true)
    setMessages((m) => [...m.map((x) => ({ ...x, needs_confirmation: false })), { role: 'user', content: message }])
    try {
      const r = await api('/api/chat', { method: 'POST', body: { message, session_id: sessionId } })
      setSessionId(r.session_id)
      setMessages((m) => [...m, { role: 'assistant', content: r.response, tools: r.tool_calls, needs_confirmation: r.needs_confirmation }])
      loadSessions()
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: e.message, error: true }])
      toast.error(e.message)
    } finally { setBusy(false); inputRef.current?.focus() }
  }

  async function open(id) {
    try { const s = await api(`/api/chat/sessions/${id}`); setSessionId(id); setMessages(s.messages); setShowHistory(false) } catch (e) { toast.error(e.message) }
  }
  async function remove(id, e) {
    e.stopPropagation()
    try { await api(`/api/chat/sessions/${id}`, { method: 'DELETE' }); if (id === sessionId) newChat(); loadSessions() } catch (err) { toast.error(err.message) }
  }
  const newChat = () => { setSessionId(null); setMessages([]); setShowHistory(false) }

  const history = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-brand-100 p-3">
        <p className="text-sm font-bold">Conversations</p>
        <button className="btn btn-ghost !p-1.5 lg:hidden" onClick={() => setShowHistory(false)} aria-label="Close history"><X className="h-4 w-4" /></button>
      </div>
      <button className="btn btn-secondary m-3" onClick={newChat}><MessageSquarePlus className="h-4 w-4" />New chat</button>
      <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {sessions.length === 0 && <li className="px-2 text-xs text-slate-500">Your past chats will appear here.</li>}
        {sessions.map((s) => (
          <li key={s.id}>
            <div role="button" tabIndex={0} onClick={() => open(s.id)} onKeyDown={(e) => e.key === 'Enter' && open(s.id)}
              className={`group flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-brand-50 ${s.id === sessionId ? 'bg-brand-50' : ''}`}>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.title}</p><p className="text-xs text-slate-500">{fmtDateTime(s.updated_at)}</p></div>
              <button className="text-slate-400 opacity-0 hover:text-red-600 focus:opacity-100 group-hover:opacity-100" onClick={(e) => remove(s.id, e)} aria-label="Delete conversation"><Trash2 className="h-4 w-4" /></button>
            </div>
          </li>))}
      </ul>
    </div>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-brand-100 lg:block">{history}</aside>
      {showHistory && <div className="fixed inset-0 z-30 lg:hidden"><div className="absolute inset-0 bg-ink/40" onClick={() => setShowHistory(false)} /><div className="relative h-full w-72">{history}</div></div>}

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-brand-100 bg-white px-4 py-3">
          <div className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-brand-600" /><h1 className="font-extrabold">AI Assistant</h1></div>
          <button className="btn btn-secondary lg:hidden" onClick={() => setShowHistory(true)}><History className="h-4 w-4" />History</button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6" aria-live="polite">
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.length === 0 && (
              <div className="py-10 text-center">
                <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 text-white"><Bot className="h-7 w-7" /></span>
                <h2 className="text-xl font-extrabold">What would you like to do?</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Search events, register, cancel, or ask about policies. I show every tool I use.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {[...SUGGESTIONS, ...(isAdmin ? [ADMIN_SUGGESTION] : [])].map((s) => (
                    <button key={s} className="rounded-full border border-brand-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-800 hover:bg-brand-50" onClick={() => send(s)}>{s.length > 60 ? 'Create an event (admin)' : s}</button>))}
                </div>
              </div>
            )}
            {messages.map((m, i) => m.role === 'user' ? (
              <div key={i} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-600 px-4 py-2.5 text-sm text-white">{m.content}</div></div>
            ) : (
              <div key={i} className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-white"><Bot className="h-4 w-4" /></span>
                <div className={`max-w-[85%] rounded-2xl rounded-tl-sm border px-4 py-3 text-sm ${m.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-brand-100 bg-white'}`}>
                  {m.error && <p className="mb-1 flex items-center gap-1 font-semibold"><AlertTriangle className="h-4 w-4" />Something went wrong</p>}
                  <Rich text={m.content} />
                  <ToolTrace tools={m.tools} />
                  {m.needs_confirmation && i === messages.length - 1 && (
                    <div className="mt-3 flex gap-2">
                      <button className="btn btn-primary !py-1.5" onClick={() => send('yes')} disabled={busy}>Yes, confirm</button>
                      <button className="btn btn-secondary !py-1.5" onClick={() => send('no')} disabled={busy}>No, keep it</button>
                    </div>)}
                </div>
              </div>))}
            {busy && <Thinking />}
            <div ref={endRef} />
          </div>
        </div>

        <form className="border-t border-brand-100 bg-white p-3 sm:p-4" onSubmit={(e) => { e.preventDefault(); send() }}>
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea ref={inputRef} rows={1} className="input max-h-32 resize-none" placeholder="Ask about events, registrations or policies…" aria-label="Message"
              value={input} onChange={(e) => setInput(e.target.value)} disabled={busy}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
            <button className="btn btn-primary h-10" disabled={busy || !input.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
          </div>
        </form>
      </section>
    </div>
  )
}
