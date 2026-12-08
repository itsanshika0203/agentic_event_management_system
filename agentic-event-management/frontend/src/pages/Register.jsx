import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { Field, Spinner } from '../components/ui'
import { useAuth } from '../lib/auth'

export default function Register() {
  const { register } = useAuth()
  const nav = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    try { await register(form.name, form.email, form.password); toast.success('Account created'); nav('/dashboard') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <AuthShell title="Create your account" subtitle="Register to browse events and use the AI assistant."
      footer={<>Already registered? <Link className="font-semibold text-brand-700 hover:underline" to="/login">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" htmlFor="name"><input id="name" required minLength={2} className="input" value={form.name} onChange={set('name')} /></Field>
        <Field label="Email" htmlFor="email"><input id="email" type="email" required className="input" value={form.email} onChange={set('email')} /></Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters"><input id="password" type="password" required minLength={8} className="input" value={form.password} onChange={set('password')} autoComplete="new-password" /></Field>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Create account</button>
      </form>
    </AuthShell>
  )
}
