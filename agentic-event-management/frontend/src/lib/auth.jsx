import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, tokenStore } from './api'
import { setTimezone } from './format'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api('/api/health').then((h) => setTimezone(h.app_timezone)).catch(() => {})
    if (!tokenStore.get()) { setLoading(false); return }
    api('/api/auth/me').then(setUser).catch(() => tokenStore.clear()).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  const login = useCallback(async (email, password) => {
    const r = await api('/api/auth/login', { method: 'POST', body: { email, password } })
    tokenStore.set(r.access_token); setUser(r.user); return r.user
  }, [])
  const register = useCallback(async (name, email, password) => {
    const r = await api('/api/auth/register', { method: 'POST', body: { name, email, password } })
    tokenStore.set(r.access_token); setUser(r.user); return r.user
  }, [])
  const logout = useCallback(() => { tokenStore.clear(); setUser(null) }, [])

  const value = useMemo(() => ({ user, setUser, loading, login, register, logout, isAdmin: user?.role === 'ADMIN' }),
    [user, loading, login, register, logout])
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}
