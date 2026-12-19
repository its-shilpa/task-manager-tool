import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'

// Keeps people on the pages that are meant for them. This is only for comfort:
// the real permission check happens on the server for every request.
//   not logged in              -> /login
//   temporary password         -> /account
//   super admin, no company    -> /companies
//   wrong role                 -> /
export default function ProtectedRoute({ only, inCompany = false }) {
  const { currentUser, isSuper, isAdmin, company } = useAuth()
  const location = useLocation()

  if (!currentUser) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  if (currentUser.mustChangePassword && location.pathname !== '/account') {
    return <Navigate to="/account" replace />
  }
  if (inCompany && isSuper && !company) return <Navigate to="/companies" replace />
  if ((only === 'super' && !isSuper) || (only === 'admin' && !isAdmin)) return <Navigate to="/" replace />

  return <Outlet />
}
