// The "New message" window: pick a colleague to write to.
// The list comes from GET /api/staff (active staff, sorted by name).

import { useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'

export default function StaffPicker({ onClose }) {
  const { user } = useAuth()

  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState(null) // the person clicked

  useEffect(() => {
    apiFetch('/api/staff')
      // The list includes me, so leave myself out
      .then((data) => setStaff(data.filter((person) => person.id !== user.id)))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [user.id])

  // Search by name, job title or department (upper/lower case doesn't matter)
  const term = search.trim().toLowerCase()
  const shown = staff.filter((person) =>
    [person.full_name, person.job_title, person.department?.name]
      .some((value) => value?.toLowerCase().includes(term))
  )

  function choose(person) {
    // TODO (Farah's "start a direct chat" route, coming next): call it here with
    // person.id, then open the chat it returns (navigate to /chats/<new chat id>).
    setChosen(person)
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

        {chosen && (
          <p className="notice">
            Coming soon: starting a direct chat with {chosen.full_name}.
          </p>
        )}

        <div className="staff-list">
          {loading && <p className="loading">Loading staff…</p>}
          {error && <p className="error">{error}</p>}
          {!loading && !error && shown.length === 0 && (
            <p className="empty">No one matches your search.</p>
          )}

          {shown.map((person) => (
            <button key={person.id} className="staff-item" onClick={() => choose(person)}>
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
