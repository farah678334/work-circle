// Wraps pages that need a logged-in user.
// Not logged in -> go to /login. Logged in -> show the page.

import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  // Still checking a saved token: wait instead of redirecting too early
  if (loading) {
    return <p className="loading">Loading…</p>
  }

  if (!user) {
    // Remember where they wanted to go, so Login can send them back there
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return children
}
