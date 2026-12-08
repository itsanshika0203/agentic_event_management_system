let TZ = import.meta.env.VITE_APP_TZ || 'Asia/Kolkata'
export const setTimezone = (tz) => { if (tz) TZ = tz }
export const getTimezone = () => TZ

const dtf = (opts) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...opts })

export const fmtDate = (iso) => dtf({ weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))
export const fmtTime = (iso) => dtf({ hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(iso))
export const fmtDateTime = (iso) => `${fmtDate(iso)}, ${fmtTime(iso)}`
export const fmtRange = (a, b) => `${fmtDate(a)} · ${fmtTime(a)} – ${fmtTime(b)}`

/** ISO (UTC) -> value for <input type="datetime-local"> in the app timezone */
export function toLocalInput(iso) {
  const parts = Object.fromEntries(
    dtf({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export const statusTone = {
  SCHEDULED: 'bg-brand-50 text-brand-700 ring-brand-200',
  CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  CANCELLED: 'bg-red-50 text-red-700 ring-red-200',
  COMPLETED: 'bg-slate-100 text-slate-600 ring-slate-200',
  SUCCESS: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  ERROR: 'bg-red-50 text-red-700 ring-red-200',
  RUNNING: 'bg-amber-50 text-amber-700 ring-amber-200',
  NEEDS_CONFIRMATION: 'bg-amber-50 text-amber-700 ring-amber-200',
  ADMIN: 'bg-brand-600 text-white ring-brand-700',
  USER: 'bg-slate-100 text-slate-600 ring-slate-200',
}
