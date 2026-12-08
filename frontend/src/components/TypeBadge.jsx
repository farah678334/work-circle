// A small outlined label with the request type: "Complaint", "Leave request", ...

import { typeLabels } from '../requestHelpers.js'

export default function TypeBadge({ type }) {
  return <span className={`type-badge ${type}`}>{typeLabels[type] || type}</span>
}
