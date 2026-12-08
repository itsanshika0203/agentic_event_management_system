import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { PageLoader } from './components/ui'
import { useAuth } from './lib/auth'
import AdminUsers from './pages/AdminUsers'
import AgentActivity from './pages/AgentActivity'
import AIAssistant from './pages/AIAssistant'
import Dashboard from './pages/Dashboard'
import EventDetails from './pages/EventDetails'
import EventForm from './pages/EventForm'
import Events from './pages/Events'
import Login from './pages/Login'
import Profile from './pages/Profile'
import Register from './pages/Register'
import Registrations from './pages/Registrations'
import Venues from './pages/Venues'

function Protected({ admin, children }) {
  const { user, loading, isAdmin } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (admin && !isAdmin) return <Navigate to="/dashboard" replace />
  return children
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <PageLoader />
  return user ? <Navigate to="/dashboard" replace /> : children
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/events" element={<Events />} />
        <Route path="/events/new" element={<Protected admin><EventForm /></Protected>} />
        <Route path="/events/:id" element={<EventDetails />} />
        <Route path="/events/:id/edit" element={<Protected admin><EventForm /></Protected>} />
        <Route path="/venues" element={<Venues />} />
        <Route path="/registrations" element={<Registrations />} />
        <Route path="/ai-assistant" element={<AIAssistant />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/admin/users" element={<Protected admin><AdminUsers /></Protected>} />
        <Route path="/admin/agent-activity" element={<Protected admin><AgentActivity /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
