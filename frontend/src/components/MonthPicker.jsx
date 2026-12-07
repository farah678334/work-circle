// "‹  December 2026  ›": move one month back or forward.
// month = "YYYY-MM". The › button stops at "latest" (no future months).

import { addMonths, formatMonth } from '../attendanceHelpers.js'

export default function MonthPicker({ month, latest, onChange }) {
  return (
    <div className="month-picker">
      <button
        className="secondary-button"
        onClick={() => onChange(addMonths(month, -1))}
        aria-label="Previous month"
      >
        ‹
      </button>
      <span className="month-name">{formatMonth(month)}</span>
      <button
        className="secondary-button"
        onClick={() => onChange(addMonths(month, 1))}
        disabled={month >= latest} // "2026-12" >= "2026-12": text compare works for YYYY-MM
        aria-label="Next month"
      >
        ›
      </button>
    </div>
  )
}
