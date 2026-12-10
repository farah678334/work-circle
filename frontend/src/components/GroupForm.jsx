// TCP-19: the "New group" window. A name, an optional description,
// and the people to add (picked from GET /api/staff, with search).

import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

// onCreate({ name, description, member_ids }): the Chats page creates the group and opens it
export default function GroupForm({ onCreate, onClose }) {
  const { user } = useAuth()

  const [staff, setStaff] = useState([])
  const [loadingStaff, setLoadingStaff] = useState(true)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState([]) // the people ticked
  const [staffError, setStaffError] = useState('') // the staff list could not load
  const [error, setError] = useState('') // the form could not be sent
  const [saving, setSaving] = useState(false)

  // The list includes me, and I'm added to the group automatically
  const loadStaff = useCallback(async () => {
    setLoadingStaff(true)
    setStaffError('')
    try {
      const data = await apiFetch('/api/staff')
      setStaff(data.filter((person) => person.id !== user.id))
    } catch (err) {
      setStaffError(err.message)
    } finally {
      setLoadingStaff(false)
    }
  }, [user.id])

  useEffect(() => {
    loadStaff()
  }, [loadStaff])

  // Search by name, job title or department
  const term = search.trim().toLowerCase()
  const shown = staff.filter((person) =>
    [person.full_name, person.job_title, person.department?.name]
      .some((value) => value?.toLowerCase().includes(term))
  )

  // Tick or untick one person
  function toggle(id) {
    setSelectedIds((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    // Quick checks before asking the server (it checks again anyway)
    if (!name.trim()) return setError('Please give the group a name.')
    if (selectedIds.length === 0) return setError('Choose at least one person.')

    setSaving(true)
    try {
      await onCreate({ name: name.trim(), description: description.trim(), member_ids: selectedIds })
      // On success the Chats page closes this window and opens the new group
    } catch (err) {
      setError(err.message) // the server's message, e.g. "One of the people does not exist"
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-top">
          <h2>New group</h2>
          <button type="button" className="text-button" onClick={onClose}>
            Close
          </button>
        </div>

        <label className="field-label" htmlFor="group-name">Group name</label>
        <input
          id="group-name"
          className="search"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Spring Festival 2027"
          autoFocus
        />

        <label className="field-label" htmlFor="group-description">Description (optional)</label>
        <input
          id="group-description"
          className="search"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What is this group for?"
        />

        <div className="field-label">
          Members {selectedIds.length > 0 && <span className="count">({selectedIds.length} chosen)</span>}
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search by name, job or department"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="staff-list">
          {loadingStaff && <Loading text="Loading staff…" />}
          {staffError && <ErrorBox message={staffError} onRetry={loadStaff} />}
          {!loadingStaff && !staffError && shown.length === 0 && (
            <EmptyState>{staff.length === 0 ? 'No colleagues to show yet.' : 'No one matches your search.'}</EmptyState>
          )}

          {shown.map((person) => (
            // A label around the checkbox: clicking anywhere on the row ticks it
            <label key={person.id} className="staff-item staff-check">
              <input
                type="checkbox"
                checked={selectedIds.includes(person.id)}
                onChange={() => toggle(person.id)}
              />
              <span>
                <span className="staff-name">{person.full_name}</span>
                <span className="staff-meta">
                  {person.job_title || 'No job title'}
                  {person.department?.name && ` · ${person.department.name}`}
                </span>
              </span>
            </label>
          ))}
        </div>

        {error && <ErrorBox message={error} />}

        <button type="submit" className="primary-button" disabled={saving}>
          {saving ? 'Creating…' : 'Create group'}
        </button>
      </form>
    </div>
  )
}
