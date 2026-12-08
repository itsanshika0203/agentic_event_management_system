import { AlertTriangle, Inbox, Loader2, X } from 'lucide-react'
import { useEffect } from 'react'
import { statusTone } from '../lib/format'

export const Spinner = ({ className = '' }) => <Loader2 className={`animate-spin ${className}`} aria-label="Loading" />

export function PageLoader({ label = 'Loading…' }) {
  return <div className="flex items-center justify-center gap-2 py-20 text-slate-500" role="status"><Spinner className="h-5 w-5" />{label}</div>
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-10 text-center" role="alert">
      <AlertTriangle className="h-8 w-8 text-red-500" />
      <p className="font-semibold">We couldn't load this page</p>
      <p className="max-w-md text-sm text-slate-500">{error?.message || 'Unknown error'}</p>
      {onRetry && <button className="btn btn-secondary" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function EmptyState({ title, hint, action }) {
  return (
    <div className="card flex flex-col items-center gap-2 p-12 text-center">
      <Inbox className="h-8 w-8 text-brand-300" />
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-slate-500">{hint}</p>}
      {action}
    </div>
  )
}

export const Badge = ({ tone, children }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${statusTone[tone] || statusTone.USER}`}>{children}</span>
)

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  )
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

export function Modal({ open, title, onClose, children, footer }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="card w-full max-w-lg p-6" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn btn-ghost !p-1" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {children}
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onClose }) {
  return (
    <Modal open={open} title={title} onClose={onClose} footer={<>
      <button className="btn btn-secondary" onClick={onClose}>Keep it</button>
      <button className={`btn ${danger ? 'bg-red-600 text-white hover:bg-red-700' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
        {busy && <Spinner className="h-4 w-4" />}{confirmLabel}
      </button>
    </>}>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  )
}

export function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
        <p className="text-sm font-semibold text-slate-500">{label}</p>
      </div>
      <p className="mt-3 text-3xl font-extrabold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

export function Progress({ value, max }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className={`h-full rounded-full ${pct >= 100 ? 'bg-amber-500' : 'bg-brand-600'}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export const DataTable = ({ children }) => (
  <div className="card overflow-x-auto"><table className="min-w-full">{children}</table></div>
)
