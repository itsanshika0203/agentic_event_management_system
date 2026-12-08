import { Activity, Bot, CalendarDays, CalendarCheck2, LayoutDashboard, LogOut, MapPin, Menu, Ticket, UserCircle, Users, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Badge } from './ui'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/events', label: 'Events', icon: CalendarDays },
  { to: '/venues', label: 'Venues', icon: MapPin },
  { to: '/registrations', label: 'Registrations', icon: Ticket },
  { to: '/ai-assistant', label: 'AI Assistant', icon: Bot },
  { to: '/profile', label: 'Profile', icon: UserCircle },
]
const ADMIN_NAV = [
  { to: '/admin/users', label: 'User management', icon: Users },
  { to: '/admin/agent-activity', label: 'Agent activity', icon: Activity },
]

function NavItem({ to, label, icon: Icon, onClick }) {
  return (
    <NavLink to={to} onClick={onClick}
      className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
        isActive ? 'bg-white/15 text-white' : 'text-brand-100 hover:bg-white/10 hover:text-white'}`}>
      <Icon className="h-[18px] w-[18px]" />{label}
    </NavLink>
  )
}

export default function Layout() {
  const { user, isAdmin, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const close = () => setOpen(false)

  const sidebar = (
    <div className="flex h-full flex-col bg-brand-900 p-4">
      <div className="mb-8 flex items-center gap-2.5 px-2 pt-1">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-white text-brand-700"><CalendarCheck2 className="h-5 w-5" /></span>
        <div className="leading-tight"><p className="text-sm font-extrabold text-white">EventPilot</p><p className="text-xs text-brand-200">Agentic event management</p></div>
      </div>
      <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
        {NAV.map((n) => <NavItem key={n.to} {...n} onClick={close} />)}
        {isAdmin && <>
          <p className="mb-1 mt-5 px-3 text-xs font-semibold text-brand-300">Administration</p>
          {ADMIN_NAV.map((n) => <NavItem key={n.to} {...n} onClick={close} />)}
        </>}
      </nav>
      <div className="mt-4 rounded-lg bg-white/10 p-3">
        <p className="truncate text-sm font-semibold text-white">{user.name}</p>
        <p className="mb-2 truncate text-xs text-brand-200">{user.email}</p>
        <div className="flex items-center justify-between">
          <Badge tone={user.role}>{user.role}</Badge>
          <button onClick={logout} className="flex items-center gap-1 text-xs font-semibold text-brand-100 hover:text-white"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={close} />
          <aside className="relative h-full w-64">{sidebar}
            <button className="absolute right-2 top-2 text-white" onClick={close} aria-label="Close menu"><X /></button>
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-brand-100 bg-white px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button>
          <span className="font-extrabold">EventPilot</span>
        </header>
        <main className={`flex-1 overflow-y-auto ${pathname.startsWith('/ai-assistant') ? '' : 'p-4 sm:p-6 lg:p-8'}`}>
          <div className={pathname.startsWith('/ai-assistant') ? 'h-full' : 'mx-auto max-w-6xl'}><Outlet /></div>
        </main>
      </div>
    </div>
  )
}
