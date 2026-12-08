// A colored label for a status (attendance or request). It always shows text too,
// so people who can't tell the colors apart can still read it.

import { statusLabels as requestStatusLabels } from '../requestHelpers.js'

const statusLabels = {
  on_time: 'On time',
  late: 'Late',
  leave: 'Leave',
  field_visit: 'Field visit',
  absent: 'Absent',
  no_record: 'No record', // a past weekday with nothing in the database
  not_checked_in: 'Not checked in', // team view: nobody has checked in yet today
  ...requestStatusLabels, // received, in_progress, approved, rejected, resolved
}

export default function StatusBadge({ status }) {
  // The class picks the color (see "status-badge" in index.css)
  return <span className={`status-badge ${status}`}>{statusLabels[status] || status}</span>
}
