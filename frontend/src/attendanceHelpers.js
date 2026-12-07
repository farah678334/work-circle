// Small helpers for the Attendance page (TCP-26 and TCP-27): times, dates and months.

// The office is in Beirut: every time is shown in Beirut time,
// even if someone opens the app from another country.
const TIME_ZONE = 'Asia/Beirut'

// "2026-12-07T06:52:10Z" -> "08:52"
export function formatTime(isoDate) {
  if (!isoDate) return '—'
  return new Date(isoDate).toLocaleTimeString('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Time between check-in and check-out: "7h 32m" (or "—" if one is missing)
export function hoursWorked(checkIn, checkOut) {
  if (!checkIn || !checkOut) return '—'
  const minutes = Math.round((new Date(checkOut) - new Date(checkIn)) / 60000)
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

// Today's date in Beirut, like "2026-12-07"
// ("en-CA" is a trick: that language writes dates as YYYY-MM-DD)
export function todayInBeirut() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE })
}

// A date from the database ("2026-12-07") is a calendar day, not a moment in time.
// We read it as UTC so it never moves to the day before or after.
function dayToDate(day) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date))
}

// "2026-12-07" -> "Monday 7 December 2026"
export function formatLongDay(day) {
  return dayToDate(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// "2026-12-07" -> "Mon 7 Dec"
export function formatShortDay(day) {
  return dayToDate(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

// Monday to Friday? (getUTCDay: 0 = Sunday, 6 = Saturday)
export function isWeekday(day) {
  const weekday = dayToDate(day).getUTCDay()
  return weekday !== 0 && weekday !== 6
}

// ---- Months are written "YYYY-MM", like the backend wants ----

// "2026-12" -> "December 2026"
export function formatMonth(month) {
  return dayToDate(`${month}-01`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  })
}

// Move a month forwards or backwards: ("2026-12", 1) -> "2027-01"
export function addMonths(month, change) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 1 + change, 1))
  return date.toISOString().slice(0, 7)
}

// Every day of a month: "2026-02" -> ["2026-02-01", ..., "2026-02-28"]
export function daysOfMonth(month) {
  const days = []
  let day = `${month}-01`
  while (day.startsWith(month)) {
    days.push(day)
    const next = dayToDate(day)
    next.setUTCDate(next.getUTCDate() + 1)
    day = next.toISOString().slice(0, 10)
  }
  return days
}
