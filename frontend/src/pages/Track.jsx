// Public tracking page (/track): follow an ANONYMOUS request without logging in.
// The tracking number + the secret code prove it is yours. No name is ever needed.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import { formatDateTime } from '../requestHelpers.js'
import StatusBadge from '../components/StatusBadge.jsx'
import RequestProgress from '../components/RequestProgress.jsx'
import ErrorBox from '../components/ErrorBox.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function Track() {
  const { user } = useAuth() // only to choose where the "Back" link goes

  const [trackingNo, setTrackingNo] = useState('')
  const [secret, setSecret] = useState('')
  const [result, setResult] = useState(null) // { tracking_no, subject, status, updates }
  const [error, setError] = useState('')
  const [canRetry, setCanRetry] = useState(false) // true when the server could not be reached
  const [searching, setSearching] = useState(false)

  async function handleSubmit(event) {
    event?.preventDefault() // no event when called from "Try again"
    if (searching) return // already searching: ignore double clicks
    setError('')
    setCanRetry(false)
    setResult(null)

    if (!trackingNo.trim() || !secret.trim()) {
      return setError('Please enter the tracking number and the secret code.')
    }

    setSearching(true)
    try {
      const data = await apiFetch('/api/requests/track', {
        method: 'POST',
        body: { tracking_no: trackingNo.trim(), secret: secret.trim() },
        isPublic: true, // no token: this page works without logging in
      })
      setResult(data)
    } catch (err) {
      // A wrong number or code gives 404. We use one message for both on purpose:
      // it doesn't tell a stranger which of the two was right.
      const notFound = err.message.startsWith('Request not found')
      setError(notFound ? 'No request found with this number and code.' : err.message)
      setCanRetry(!notFound) // "Try again" only helps for server problems, not a wrong code
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="login-page">
      <div className="track-card">
        <Link to={user ? '/complaints' : '/login'} className="back-link">
          ← {user ? 'Back to Work Circle' : 'Back to sign in'}
        </Link>

        <h1>Track an anonymous request</h1>
        <p className="subtitle">
          Enter the tracking number and the secret code you saved when you sent it.
        </p>

        <form className="track-form" onSubmit={handleSubmit}>
          <label htmlFor="tracking-no">Tracking number</label>
          <input
            id="tracking-no"
            value={trackingNo}
            onChange={(e) => setTrackingNo(e.target.value)}
            placeholder="REQ-0107"
            autoComplete="off"
          />

          <label htmlFor="secret">Secret code</label>
          <input
            id="secret"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="The long code"
            autoComplete="off"
            spellCheck={false}
          />

          {error && <ErrorBox message={error} onRetry={canRetry ? () => handleSubmit() : undefined} />}

          <button type="submit" className="primary-button" disabled={searching}>
            {searching ? 'Searching…' : 'Track request'}
          </button>
        </form>

        {result && <TrackResult result={result} />}
      </div>
    </div>
  )
}

// What the sender is allowed to see: subject, status and the replies
// (never who replied: the backend doesn't send names here)
function TrackResult({ result }) {
  return (
    <section className="track-result">
      <div className="request-top">
        <span className="tracking-no">{result.tracking_no}</span>
        <StatusBadge status={result.status} />
      </div>
      <h2 className="request-title">{result.subject}</h2>

      <RequestProgress status={result.status} />

      <h3 className="thread-title">Replies</h3>
      {result.updates.length === 0 ? (
        <EmptyState>No replies yet. Check again later.</EmptyState>
      ) : (
        <ol className="thread">
          {result.updates.map((update, index) => (
            <li key={index} className="thread-item">
              <div className="thread-meta">
                <strong>Reply</strong>
                <span>{formatDateTime(update.at)}</span>
              </div>
              {update.message && <p className="thread-message">{update.message}</p>}
              {update.status && (
                <div className="thread-status">
                  Status changed to <StatusBadge status={update.status} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
