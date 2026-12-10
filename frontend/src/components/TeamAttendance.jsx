// TCP-27: the "Team" tab (HR, director, admin and heads of department only).
// Who is in today, with search and a department filter, plus the Excel export.

import { useCallback, useEffect, useState } from 'react'
import { apiDownload, apiFetch } from '../api.js'
import { formatLongDay, formatTime, todayInBeirut } from '../attendanceHelpers.js'
import StatusBadge from './StatusBadge.jsx'
import MonthPicker from './MonthPicker.jsx'
import Tile from './Tile.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

export default function TeamAttendance() {
  // { date, summary, people }. The backend decides who I see:
  // HR, director and admin see everyone; a head sees their own department.
  const [team, setTeam] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState('') // '' = all departments

  const loadTeam = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setTeam(await apiFetch('/api/attendance/team'))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTeam()
  }, [loadTeam])

  if (loading) return <Loading text="Loading the team…" />
  if (error) return <ErrorBox message={error} onRetry={loadTeam} />

  const { summary, people } = team

  // The departments of the people I see (each one once), for the filter
  const departments = []
  for (const person of people) {
    if (person.department && !departments.some((d) => d.id === person.department.id)) {
      departments.push(person.department)
    }
  }

  // Search by name or job title, then keep only the chosen department
  const term = search.trim().toLowerCase()
  const shown = people.filter(
    (person) =>
      [person.full_name, person.job_title].some((value) => value?.toLowerCase().includes(term)) &&
      (!departmentId || person.department?.id === departmentId)
  )

  return (
    <>
      <div className="section-top">
        <h2>Today · {formatLongDay(team.date)}</h2>
        <span className="count">{summary.total} people</span>
      </div>

      <div className="tiles">
        <Tile number={summary.on_time} label="Present on time" />
        <Tile number={summary.late} label="Late" />
        <Tile number={summary.leave} label="On leave" />
        <Tile number={summary.field_visit} label="Field visit" />
        <Tile number={summary.absent} label="Absent" />
        <Tile number={summary.not_checked_in} label="Not checked in" highlight />
      </div>

      <div className="filters">
        <input
          className="search"
          type="search"
          placeholder="Search by name or job title"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {/* Only useful when I see more than one department (a head sees one) */}
        {departments.length > 1 && (
          <select
            className="search"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            aria-label="Department"
          >
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyState>
          {people.length === 0 ? 'There is nobody in your team yet.' : 'No one matches your search.'}
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                {/* hide-on-phone: no room for it on a phone, Status matters more */}
                <th className="hide-on-phone">Job title</th>
                <th>Department</th>
                <th>Status</th>
                <th>In</th>
                <th>Out</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((person) => (
                <tr key={person.id}>
                  <td className="person-name">{person.full_name}</td>
                  <td className="hide-on-phone">{person.job_title || '—'}</td>
                  <td>{person.department?.name || '—'}</td>
                  <td>
                    <StatusBadge status={person.status} />
                  </td>
                  <td>{formatTime(person.check_in_at)}</td>
                  <td>{formatTime(person.check_out_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ExportBox />
    </>
  )
}

// ---------- "Export month to Excel" ----------
function ExportBox() {
  const thisMonth = todayInBeirut().slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState('')

  async function handleExport() {
    if (preparing) return // one download at a time
    setPreparing(true)
    setError('')
    try {
      // apiDownload (api.js) sends the token and saves the file
      await apiDownload(`/api/attendance/export?month=${month}`, `attendance-${month}.xlsx`)
    } catch (err) {
      setError(err.message)
    } finally {
      setPreparing(false)
    }
  }

  return (
    <section className="export-box">
      <div>
        <h2>Export to Excel</h2>
        <p>One row per person per day, plus a summary sheet.</p>
      </div>
      <div className="export-actions">
        <MonthPicker month={month} latest={thisMonth} onChange={setMonth} />
        <button className="primary-button" onClick={handleExport} disabled={preparing}>
          {preparing ? 'Preparing…' : 'Export month to Excel'}
        </button>
      </div>
      {error && <ErrorBox message={error} onRetry={handleExport} />}
    </section>
  )
}
