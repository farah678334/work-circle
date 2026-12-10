// TCP-37: "Loading…" with a small spinning circle.
// If it takes long (the free server can be asleep), a second line explains why.

import { useEffect, useState } from 'react'

export default function Loading({ text = 'Loading…' }) {
  const [slow, setSlow] = useState(false)

  // After 5 seconds, show the "waking up" line. The timer is cleared if the
  // data arrives first (this component disappears, and the cleanup runs).
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => clearTimeout(timer)
  }, [])

  return (
    // role="status": screen readers announce it politely
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>
        {text}
        {slow && <span className="loading-slow">The server may be waking up, this can take up to a minute.</span>}
      </span>
    </div>
  )
}
