// A colored label for an attendance status. It always shows text too,
// so people who can't tell the colors apart can still read it.

const statusLabels = {
  on_time: 'On time',
  late: 'Late',
  leave: 'Leave',
  field_visit: 'Field visit',
  absent: 'Absent',
  no_record: 'No record', // a past weekday with nothing in the database
  not_checked_in: 'Not checked in', // team view: nobody has checked in yet today
}

export default function StatusBadge({ status }) {
  // The class picks the color (see "status-badge" in index.css)
  return <span className={`status-badge ${status}`}>{statusLabels[status] || status}</span>
}
