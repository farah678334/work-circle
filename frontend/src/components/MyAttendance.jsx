// TCP-26: "My attendance". Today's card (check in / check out),
// the month's summary tiles, and a table of the month's days.

import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import {
  daysOfMonth,
  formatLongDay,
  formatShortDay,
  formatTime,
  hoursWorked,
  isWeekday,
  todayInBeirut,
} from '../attendanceHelpers.js'
import StatusBadge from './StatusBadge.jsx'
import MonthPicker from './MonthPicker.jsx'
import Tile from './Tile.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

export default function MyAttendance() {
  const thisMonth = todayInBeirut().slice(0, 7) // "2026-12"

  // Today: { date, record }. record = null when I haven't checked in yet.
  const [today, setToday] = useState(null)
  const [todayError, setTodayError] = useState('')
  const [busy, setBusy] = useState(false) // true while check in / out is being sent
  const [actionError, setActionError] = useState('')

  // The month shown in the table: { summary, days }
  const [month, setMonth] = useState(thisMonth)
  const [monthData, setMonthData] = useState(null)
  const [loadingMonth, setLoadingMonth] = useState(true)
  const [monthError, setMonthError] = useState('')

  // Today's record decides which button to show
  const loadToday = useCallback(async () => {
    setTodayError('')
    try {
      setToday(await apiFetch('/api/attendance/today'))
    } catch (err) {
      setTodayError(err.message)
    }
  }, [])

  useEffect(() => {
    loadToday()
  }, [loadToday])

  const loadMonth = useCallback(async () => {
    setLoadingMonth(true)
    try {
      setMonthData(await apiFetch(`/api/attendance/me?month=${month}`))
      setMonthError('')
    } catch (err) {
      setMonthError(err.message)
    } finally {
      setLoadingMonth(false)
    }
  }, [month])

  // Load again whenever another month is picked
  useEffect(() => {
    loadMonth()
  }, [loadMonth])

  // Check in or check out. action = "check-in" or "check-out".
  // The backend answers with today's record, so we just put it on screen.
  async function handleAction(action) {
    if (busy) return // already sending: a double click must not send twice
    setBusy(true)
    setActionError('')
    try {
      const record = await apiFetch(`/api/attendance/${action}`, { method: 'POST' })
      setToday((old) => ({ ...old, record }))
      if (month === thisMonth) loadMonth() // today's row and the tiles changed
    } catch (err) {
      setActionError(err.message) // e.g. "You have not checked in today"
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <TodayCard
        today={today}
        loadError={todayError}
        onRetry={loadToday}
        actionError={actionError}
        busy={busy}
        onAction={handleAction}
      />

      <div className="section-top">
        <h2>My month</h2>
        <MonthPicker month={month} latest={thisMonth} onChange={setMonth} />
      </div>

      {/* While another month loads, hide the old one (it would show the wrong days) */}
      {loadingMonth && <Loading text="Loading your month…" />}
      {!loadingMonth && monthError && <ErrorBox message={monthError} onRetry={loadMonth} />}

      {!loadingMonth && monthData && !monthError && (
        <>
          <SummaryTiles summary={monthData.summary} />
          <MonthTable month={month} days={monthData.days} />
        </>
      )}
    </>
  )
}

// ---------- Today's card ----------
// loadError = today could not be loaded (with "Try again");
// actionError = check in / out failed (pressing the button again is the retry)
function TodayCard({ today, loadError, onRetry, actionError, busy, onAction }) {
  if (!today) {
    return (
      <section className="today-card">
        {loadError ? <ErrorBox message={loadError} onRetry={onRetry} /> : <Loading text="Loading today…" />}
      </section>
    )
  }

  const record = today.record

  return (
    <section className="today-card">
      <div className="today-top">
        <span className="today-label">Today</span>
        <span className="today-date">{formatLongDay(today.date)}</span>
      </div>

      {/* 1) Not checked in yet: one big button */}
      {!record && (
        <button className="primary-button check-button" onClick={() => onAction('check-in')} disabled={busy}>
          {busy ? 'Checking in…' : 'Check in'}
        </button>
      )}

      {/* HR marked today by hand (leave, field visit, absent): nothing to press */}
      {record && !record.check_in_at && (
        <div className="today-times">
          <StatusBadge status={record.status} />
          <span className="today-note">{record.note || 'Marked by HR'}</span>
        </div>
      )}

      {/* 2) Checked in, not out yet: time, badge, and the Check out button */}
      {record?.check_in_at && !record.check_out_at && (
        <>
          <div className="today-times">
            <Time label="Checked in" value={formatTime(record.check_in_at)} />
            <StatusBadge status={record.status} />
          </div>
          <button className="secondary-button check-button" onClick={() => onAction('check-out')} disabled={busy}>
            {busy ? 'Checking out…' : 'Check out'}
          </button>
        </>
      )}

      {/* 3) Checked in and out: both times and the hours worked */}
      {record?.check_in_at && record.check_out_at && (
        <div className="today-times">
          <Time label="Checked in" value={formatTime(record.check_in_at)} />
          <Time label="Checked out" value={formatTime(record.check_out_at)} />
          <Time label="Worked" value={hoursWorked(record.check_in_at, record.check_out_at)} />
          <StatusBadge status={record.status} />
        </div>
      )}

      {actionError && <ErrorBox message={actionError} />}
    </section>
  )
}

// A small "label above a big time" block
function Time({ label, value }) {
  return (
    <div className="time-block">
      <span className="time-label">{label}</span>
      <span className="time-value">{value}</span>
    </div>
  )
}

// ---------- The month's numbers ----------
function SummaryTiles({ summary }) {
  return (
    <div className="tiles">
      <Tile number={summary.on_time_days} label="Days on time" />
      <Tile number={summary.late_days} label="Days late" />
      <Tile number={summary.leave_days} label="Leave days" />
      <Tile number={summary.field_visit_days} label="Field visits" />
      <Tile
        number={`${summary.leave_days_left} of ${summary.leave_allowance}`}
        label="Leave days left this year"
        highlight
      />
    </div>
  )
}

// ---------- The month's days ----------
function MonthTable({ month, days }) {
  const today = todayInBeirut()

  // The database only has rows for days with a record. We also add every
  // past weekday without one, as "No record". (Not "Absent": HR marks absences.)
  const recordByDay = Object.fromEntries(days.map((day) => [day.work_date, day]))
  const rows = daysOfMonth(month)
    .filter((day) => recordByDay[day] || (day < today && isWeekday(day)))
    .map((day) => recordByDay[day] || { work_date: day, status: 'no_record' })
    .reverse() // newest day on top

  if (rows.length === 0) {
    return <EmptyState>Nothing recorded in this month yet. Days appear here once you check in.</EmptyState>
  }

  return (
    // The wrapper scrolls sideways on small phones instead of breaking the page
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>In</th>
            <th>Out</th>
            <th>Hours</th>
            <th>Status</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.work_date} className={row.status === 'no_record' ? 'muted-row' : ''}>
              <td>{formatShortDay(row.work_date)}</td>
              <td>{formatTime(row.check_in_at)}</td>
              <td>{formatTime(row.check_out_at)}</td>
              <td>{hoursWorked(row.check_in_at, row.check_out_at)}</td>
              <td>
                <StatusBadge status={row.status} />
              </td>
              <td className="note-cell">{row.note || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
