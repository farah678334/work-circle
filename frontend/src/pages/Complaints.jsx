// Complaints & requests page (TCP-31): send a new request.

import { useState } from 'react'
import RequestForm from '../components/RequestForm.jsx'

export default function Complaints() {
  const [sentNotice, setSentNotice] = useState('') // "Request sent · REQ-0106"

  return (
    <div className="page requests-page">
      <h1>Complaints & requests</h1>
      {sentNotice && <p className="notice">{sentNotice}</p>}
      <RequestForm onSent={(trackingNo) => setSentNotice(`Request sent · ${trackingNo}`)} />
    </div>
  )
}
