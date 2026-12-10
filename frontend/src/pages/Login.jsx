// Login page: email + password, sent to Farah's backend.

import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import ErrorBox from '../components/ErrorBox.jsx'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [slow, setSlow] = useState(false) // true when signing in takes more than 5 seconds

  // The live server (Render, free plan) falls asleep when nobody uses it.
  // Waking it up can take up to a minute, so after 5 seconds we explain the wait.
  useEffect(() => {
    if (!sending) return
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => {
      clearTimeout(timer) // finished (or failed) before 5 seconds: no message
      setSlow(false)
    }
  }, [sending])

  // The page they tried to open before logging in (or Chats by default)
  const goTo = location.state?.from || '/chats'

  // Already logged in? No need to see this page.
  if (user) {
    return <Navigate to={goTo} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault() // stop the browser from reloading the page
    if (sending) return // already signing in: ignore double clicks
    setError('')

    if (!email || !password) {
      setError('Please enter your email and password.')
      return
    }

    setSending(true)
    try {
      await login(email, password)
      navigate(goTo, { replace: true })
    } catch (err) {
      // The backend sends "Wrong email or password" for a 401
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1>Work Circle</h1>
        <p className="subtitle">Al Jana Staff Hub. Sign in to continue.</p>

        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <ErrorBox message={error} />}
        {slow && <p className="notice">Waking up the server, this can take up to a minute…</p>}

        <button type="submit" disabled={sending}>
          {sending ? 'Signing in…' : 'Sign in'}
        </button>

        {/* Anonymous senders follow their request here, without logging in */}
        <Link to="/track" className="login-link">
          Track an anonymous request
        </Link>
      </form>
    </div>
  )
}
