// Names and small helpers for complaints & requests (TCP-31, TCP-32, tracking page).

// The values the backend uses -> the words people see
export const typeLabels = {
  complaint: 'Complaint',
  suggestion: 'Suggestion',
  leave: 'Leave request',
  it_issue: 'IT issue',
}

export const recipientLabels = {
  hr: 'HR',
  director: 'Director',
  department_head: 'My head of department',
}

// The order a request moves through. The last three are "final" answers.
export const statusOrder = ['received', 'in_progress', 'approved', 'rejected', 'resolved']
export const finalStatuses = ['approved', 'rejected', 'resolved']

export const statusLabels = {
  received: 'Received',
  in_progress: 'In progress',
  approved: 'Approved',
  rejected: 'Rejected',
  resolved: 'Resolved',
}

// Who may receive each type of request
export function allowedRecipients(type) {
  if (type === 'it_issue') return ['hr'] // IT issues always go to HR
  if (type === 'leave') return ['hr', 'department_head'] // not the director
  return ['hr', 'director', 'department_head']
}

// Shown in Beirut time, like the rest of the app
const TIME_ZONE = 'Asia/Beirut'

// "2026-12-08T09:30:00Z" -> "8 Dec 2026"
export function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('en-GB', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

// "2026-12-08T09:30:00Z" -> "8 Dec 2026, 11:30"
export function formatDateTime(isoDate) {
  return new Date(isoDate).toLocaleString('en-GB', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// A leave date from the database ("2026-12-21") -> "Mon 21 Dec 2026"
// (read as UTC so the day never shifts)
export function formatLeaveDay(day) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
