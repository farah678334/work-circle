// TCP-32: a list of requests. box = "mine" (requests I sent) or "inbox" (requests sent to me).

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { formatDate, recipientLabels, statusLabels, statusOrder } from '../requestHelpers.js'
import StatusBadge from './StatusBadge.jsx'
import TypeBadge from './TypeBadge.jsx'

export default function RequestList({ box }) {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('') // '' = all statuses

  // GET /api/requests/mine or /api/requests/inbox (the backend sorts newest first)
  useEffect(() => {
    apiFetch(`/api/requests/${box}`)
      .then((data) => setRequests(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [box])

  if (loading) return <p className="loading">Loading requests…</p>
  if (error) return <p className="error">{error}</p>

  const shown = statusFilter ? requests.filter((request) => request.status === statusFilter) : requests

  return (
    <>
      <div className="filters">
        <select
          className="search"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {statusOrder.map((status) => (
            <option key={status} value={status}>
              {statusLabels[status]}
            </option>
          ))}
        </select>
        <span className="count">
          {shown.length} {shown.length === 1 ? 'request' : 'requests'}
        </span>
      </div>

      {requests.length === 0 && box === 'mine' && (
        <p className="empty">
          You haven't sent any requests yet. (Anonymous requests are never listed here: follow
          them with your tracking number and secret code.)
        </p>
      )}
      {requests.length === 0 && box === 'inbox' && (
        <p className="empty">No requests have been sent to you yet.</p>
      )}
      {requests.length > 0 && shown.length === 0 && (
        <p className="empty">No requests with this status.</p>
      )}

      <div className="request-list">
        {shown.map((request) => (
          // "from" tells the detail page which list we came from (for the Back link
          // and to know if I'm the receiver, who may change the status)
          <Link key={request.id} to={`/complaints/${request.id}?from=${box}`} className="request-row">
            <div className="request-main">
              <div className="request-top">
                <span className="tracking-no">{request.tracking_no}</span>
                <TypeBadge type={request.type} />
              </div>
              <span className="request-subject">{request.subject}</span>
              <span className="request-meta">
                {box === 'mine' ? (
                  `To ${recipientLabels[request.recipient]}`
                ) : (
                  // Anonymous requests have no sender at all
                  <>From {request.sender?.full_name || <em>Anonymous</em>}</>
                )}
                {' · '}Updated {formatDate(request.updated_at)}
              </span>
            </div>
            <StatusBadge status={request.status} />
          </Link>
        ))}
      </div>
    </>
  )
}
