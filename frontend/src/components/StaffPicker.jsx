// The "New message" window: pick a colleague to write to.
// The list comes from GET /api/staff (active staff, sorted by name).

import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

// onChoose(person): the Chats page opens (or creates) the direct chat with that person
export default function StaffPicker({ onChoose, onClose }) {
  const { user } = useAuth()

  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [opening, setOpening] = useState(null) // the person whose chat is opening
  const [openError, setOpenError] = useState('')

  // The list includes me, so leave myself out
  const loadStaff = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiFetch('/api/staff')
      setStaff(data.filter((person) => person.id !== user.id))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    loadStaff()
  }, [loadStaff])

  // Search by name, job title or department (upper/lower case doesn't matter)
  const term = search.trim().toLowerCase()
  const shown = staff.filter((person) =>
    [person.full_name, person.job_title, person.department?.name]
      .some((value) => value?.toLowerCase().includes(term))
  )

  async function choose(person) {
    if (opening) return // already opening one: ignore double clicks
    setOpening(person)
    setOpenError('')
    try {
      // The backend returns our existing chat, or creates a new one.
      // On success the Chats page closes this window and opens the chat.
      await onChoose(person)
    } catch (err) {
      setOpenError(err.message)
      setOpening(null)
    }
  }

  return (
    // Clicking the dark background closes the window
    <div className="modal-backdrop" onClick={onClose}>
      {/* stopPropagation: clicks inside the window don't close it */}
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-top">
          <h2>New message</h2>
          <button className="text-button" onClick={onClose}>
            Close
          </button>
        </div>

        <input
          className="search"
          type="search"
          placeholder="Search by name, job or department"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />

        {opening && <p className="notice">Opening your chat with {opening.full_name}…</p>}
        {openError && <ErrorBox message={openError} />}

        <div className="staff-list">
          {loading && <Loading text="Loading staff…" />}
          {error && <ErrorBox message={error} onRetry={loadStaff} />}
          {!loading && !error && shown.length === 0 && (
            <EmptyState>{staff.length === 0 ? 'No colleagues to show yet.' : 'No one matches your search.'}</EmptyState>
          )}

          {shown.map((person) => (
            <button
              key={person.id}
              className="staff-item"
              onClick={() => choose(person)}
              disabled={Boolean(opening)}
            >
              <span className="staff-name">{person.full_name}</span>
              <span className="staff-meta">
                {person.job_title || 'No job title'}
                {person.department?.name && ` · ${person.department.name}`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
