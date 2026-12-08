import { Bot, CalendarCheck2, ShieldCheck, Sparkles } from 'lucide-react'

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-brand-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-white text-brand-700"><CalendarCheck2 /></span>
          <span className="text-lg font-extrabold">EventPilot</span>
        </div>
        <div>
          <h2 className="max-w-md text-4xl font-extrabold leading-tight">Run events by asking, not by clicking.</h2>
          <ul className="mt-8 space-y-4 text-brand-100">
            <li className="flex gap-3"><Bot className="h-5 w-5 shrink-0" />Ask the assistant to find, register or cancel. It checks seats and venues first.</li>
            <li className="flex gap-3"><Sparkles className="h-5 w-5 shrink-0" />Policy answers come from your own documents, never from guesses.</li>
            <li className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0" />Every agent step is logged for admins to review.</li>
          </ul>
        </div>
        <p className="text-sm text-brand-300">Agentic AI Smart Event Management System</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">{subtitle}</p>
          {children}
          <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>
        </div>
      </div>
    </div>
  )
}
