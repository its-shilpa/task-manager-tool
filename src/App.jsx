import { Navigate, Route, Routes } from 'react-router-dom'
import DashboardLayout from './components/layout/DashboardLayout'
import ProtectedRoute from './components/layout/ProtectedRoute'
import EmptyState from './components/ui/EmptyState'
import { useAuth } from './context/AuthProvider'
import Account from './pages/Account'
import Chat from './pages/Chat'
import Companies from './pages/Companies'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import People from './pages/People'
import TaskDetail from './pages/TaskDetail'
import TaskForm from './pages/TaskForm'
import Tasks from './pages/Tasks'
import TeamDetail from './pages/TeamDetail'
import Teams from './pages/Teams'

// "/" sends people to the right place
function Home() {
  const { isSuper, company } = useAuth()
  return <Navigate to={isSuper && !company ? '/companies' : '/dashboard'} replace />
}

export default function App() {
  const { status, refreshUser } = useAuth()

  if (status === 'loading') {
    return (
      <p role="status" className="flex min-h-screen items-center justify-center px-6 text-center text-muted">
        Starting TaskFlow... The first visit of the day can take up to a minute.
      </p>
    )
  }
  if (status === 'offline') {
    return (
      <div className="mx-auto max-w-lg px-4 py-24">
        <EmptyState icon="alert" title="The server is not reachable" text="It may still be starting. Wait a moment and try again.">
          <button type="button" onClick={refreshUser} className="btn-gradient">Try again</button>
        </EmptyState>
      </div>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {/* Everybody who is logged in */}
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Home />} />
        <Route element={<DashboardLayout />}>
          <Route path="/account" element={<Account />} />

          <Route element={<ProtectedRoute only="super" />}>
            <Route path="/companies" element={<Companies />} />
          </Route>

          {/* Inside one company */}
          <Route element={<ProtectedRoute inCompany />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/tasks/new" element={<TaskForm />} />
            <Route path="/tasks/:id" element={<TaskDetail />} />
            <Route path="/tasks/:id/edit" element={<TaskForm />} />
            <Route path="/teams" element={<Teams />} />
            <Route path="/teams/:id" element={<TeamDetail />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/chat/:kind/:id" element={<Chat />} />

            <Route element={<ProtectedRoute only="admin" />}>
              <Route path="/people" element={<People />} />
            </Route>
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
