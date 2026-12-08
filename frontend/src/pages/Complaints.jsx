// Complaints & requests page.
// Tabs: "New request" (TCP-31) | "My requests" | "Inbox" (TCP-32).
// The tab is in the address (/complaints?tab=mine) so the Back link can return to it.
// One open request: /complaints/<id>?from=mine (or from=inbox).

import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import RequestForm from '../components/RequestForm.jsx'
import RequestList from '../components/RequestList.jsx'
import RequestDetail from '../components/RequestDetail.jsx'

// The roles that receive requests (staff would always get an empty inbox)
const inboxRoles = ['hr', 'director', 'head']

export default function Complaints() {
  const { user } = useAuth()
  const { requestId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const [sentNotice, setSentNotice] = useState('') // "Request sent · REQ-0106"

  const hasInbox = inboxRoles.includes(user.role)

  // A request is open: show only that one
  if (requestId) {
    return (
      <div className="page requests-page">
        {/* key: a fresh detail (and empty reply box) for every request */}
        <RequestDetail key={requestId} requestId={requestId} from={searchParams.get('from')} />
      </div>
    )
  }

  // Which tab? From the address; anything unknown -> "New request"
  let tab = searchParams.get('tab') || 'new'
  if (!['new', 'mine', 'inbox'].includes(tab) || (tab === 'inbox' && !hasInbox)) tab = 'new'

  function openTab(name) {
    setSentNotice('')
    setSearchParams({ tab: name })
  }

  // A normal request was sent: say so, then show it in My requests
  function handleSent(trackingNo) {
    setSentNotice(`Request sent · ${trackingNo}`)
    setSearchParams({ tab: 'mine' })
  }

  const tabs = [
    { name: 'new', label: 'New request' },
    { name: 'mine', label: 'My requests' },
  ]
  if (hasInbox) tabs.push({ name: 'inbox', label: 'Inbox' })

  return (
    <div className="page requests-page">
      <h1>Complaints & requests</h1>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.name}
            role="tab"
            aria-selected={tab === t.name}
            className={tab === t.name ? 'tab active' : 'tab'}
            onClick={() => openTab(t.name)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="tab-body">
        {sentNotice && tab === 'mine' && <p className="notice">{sentNotice}</p>}

        {tab === 'new' && <RequestForm onSent={handleSent} />}
        {/* key: a new list (fresh load) when switching between the two */}
        {tab === 'mine' && <RequestList key="mine" box="mine" />}
        {tab === 'inbox' && <RequestList key="inbox" box="inbox" />}
      </div>
    </div>
  )
}
