// TCP-32: one request. All its details, the progress bar, the replies,
// and a reply box (the receiver can also change the status).

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import {
  finalStatuses,
  formatDateTime,
  formatLeaveDay,
  recipientLabels,
  statusLabels,
  statusOrder,
} from '../requestHelpers.js'
import StatusBadge from './StatusBadge.jsx'
import TypeBadge from './TypeBadge.jsx'
import RequestProgress from './RequestProgress.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

// from = "mine" or "inbox": the list we came from.
// Opened from the Inbox = I'm the receiver, so I get the status buttons.
// (The database checks it again: only the real receiver can change a status.)
export default function RequestDetail({ requestId, from }) {
  const isReceiver = from === 'inbox'

  const [request, setRequest] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // GET /api/requests/:id -> the request with sender and updates (oldest first)
  const loadRequest = useCallback(async () => {
    try {
      setRequest(await apiFetch(`/api/requests/${requestId}`))
      setError('')
    } catch (err) {
      setError(err.message) // 404 "Request not found" if it isn't mine to see
    } finally {
      setLoading(false)
    }
  }, [requestId])

  useEffect(() => {
    loadRequest()
  }, [loadRequest])

  const backLink = (
    <Link to={`/complaints?tab=${from === 'inbox' ? 'inbox' : 'mine'}`} className="back-link">
      ← {from === 'inbox' ? 'Inbox' : 'My requests'}
    </Link>
  )

  // "Try again" after the request failed to load
  function retry() {
    setLoading(true)
    loadRequest()
  }

  if (loading) return <Loading text="Loading the request…" />
  if (error) {
    return (
      <>
        {backLink}
        <ErrorBox message={error} onRetry={retry} />
      </>
    )
  }

  // The receiver sees "Head of department", the sender "My head of department"
  const to =
    request.recipient === 'department_head' && isReceiver
      ? 'Head of department'
      : recipientLabels[request.recipient]

  return (
    <>
      {backLink}

      <section className="request-card">
        <div className="request-top">
          <span className="tracking-no">{request.tracking_no}</span>
          <TypeBadge type={request.type} />
          <StatusBadge status={request.status} />
        </div>
        <h2 className="request-title">{request.subject}</h2>

        <dl className="request-facts">
          <div>
            <dt>From</dt>
            <dd>{request.is_anonymous ? <em>Anonymous</em> : request.sender?.full_name || 'Unknown'}</dd>
          </div>
          <div>
            <dt>To</dt>
            <dd>{to}</dd>
          </div>
          <div>
            <dt>Sent</dt>
            <dd>{formatDateTime(request.created_at)}</dd>
          </div>
          <div>
            <dt>Last update</dt>
            <dd>{formatDateTime(request.updated_at)}</dd>
          </div>
          {request.type === 'leave' && request.leave_start && (
            <div>
              <dt>Leave</dt>
              <dd>
                {formatLeaveDay(request.leave_start)} → {formatLeaveDay(request.leave_end)}
              </dd>
            </div>
          )}
        </dl>

        {request.details ? (
          <p className="request-details">{request.details}</p>
        ) : (
          <EmptyState>No details were written.</EmptyState>
        )}

        <RequestProgress status={request.status} />
      </section>

      <h3 className="thread-title">Updates</h3>
      <UpdatesThread updates={request.updates} />

      <ReplyBox request={request} isReceiver={isReceiver} onSent={loadRequest} />
    </>
  )
}

// ---------- The replies and status changes, oldest first ----------
function UpdatesThread({ updates }) {
  if (updates.length === 0) {
    return <EmptyState>No replies yet. Messages and status changes will appear here.</EmptyState>
  }

  return (
    <ol className="thread">
      {updates.map((update) => (
        <li key={update.id} className="thread-item">
          <div className="thread-meta">
            <strong>{update.author?.full_name || 'Unknown'}</strong>
            <span>{formatDateTime(update.created_at)}</span>
          </div>
          {update.message && <p className="thread-message">{update.message}</p>}
          {update.new_status && (
            <div className="thread-status">
              Status changed to <StatusBadge status={update.new_status} />
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

// ---------- Write a reply (and maybe change the status) ----------
function ReplyBox({ request, isReceiver, onSent }) {
  const [message, setMessage] = useState('')
  const [newStatus, setNewStatus] = useState('') // '' = keep the status
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const isLeave = request.type === 'leave'
  // Leave requests get two big buttons instead of the status picker
  const showLeaveButtons = isReceiver && isLeave && !finalStatuses.includes(request.status)

  // status = the new status to send, or null for "message only"
  async function send(status) {
    if (sending) return // already sending: never send the same reply twice
    setError('')
    if (!message.trim() && !status) return setError('Write a message or choose a new status.')

    setSending(true)
    try {
      const body = { message: message.trim() }
      if (status) body.status = status // only the receiver ever sends a status
      await apiFetch(`/api/requests/${request.id}/reply`, { method: 'POST', body })
      setMessage('')
      setNewStatus('')
      await onSent() // reload: new reply, new status, new progress bar
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    send(newStatus || null)
  }

  return (
    <form className="reply-box" onSubmit={handleSubmit}>
      <label className="field-label" htmlFor="reply">
        {isReceiver ? 'Reply to the sender' : 'Add a message'}
      </label>
      <textarea
        id="reply"
        className="search"
        rows={3}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Write your message…"
      />

      {/* Receiver of a normal request: choose a new status (optional) */}
      {isReceiver && !isLeave && (
        <select
          className="search"
          value={newStatus}
          onChange={(e) => setNewStatus(e.target.value)}
          aria-label="New status"
        >
          <option value="">Keep status: {statusLabels[request.status]}</option>
          {statusOrder
            .filter((status) => status !== request.status)
            .map((status) => (
              <option key={status} value={status}>
                Change to: {statusLabels[status]}
              </option>
            ))}
        </select>
      )}

      {error && <ErrorBox message={error} />}

      <div className="reply-actions">
        {showLeaveButtons && (
          <>
            <button type="button" className="approve-button" onClick={() => send('approved')} disabled={sending}>
              Approve
            </button>
            <button type="button" className="reject-button" onClick={() => send('rejected')} disabled={sending}>
              Reject
            </button>
          </>
        )}
        <button
          type="submit"
          className={showLeaveButtons ? 'secondary-button' : 'primary-button'}
          disabled={sending}
        >
          {sending ? 'Sending…' : showLeaveButtons ? 'Send message only' : 'Send'}
        </button>
      </div>
    </form>
  )
}
