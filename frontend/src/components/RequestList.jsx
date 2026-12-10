// TCP-32: a list of requests. box = "mine" (requests I sent) or "inbox" (requests sent to me).

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { formatDate, recipientLabels, statusLabels, statusOrder } from '../requestHelpers.js'
import StatusBadge from './StatusBadge.jsx'
import TypeBadge from './TypeBadge.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

export default function RequestList({ box }) {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('') // '' = all statuses

  // GET /api/requests/mine or /api/requests/inbox (the backend sorts newest first)
  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRequests(await apiFetch(`/api/requests/${box}`))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [box])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  if (loading) return <Loading text="Loading requests…" />
  if (error) return <ErrorBox message={error} onRetry={loadRequests} />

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
        <EmptyState>
          No requests yet. Use the "New request" tab to send one. (Anonymous requests are never
          listed here: follow them with your tracking number and secret code.)
        </EmptyState>
      )}
      {requests.length === 0 && box === 'inbox' && (
        <EmptyState>No requests yet. Requests sent to you will appear here.</EmptyState>
      )}
      {requests.length > 0 && shown.length === 0 && (
        <EmptyState>No requests with this status. Choose "All statuses" to see them all.</EmptyState>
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
