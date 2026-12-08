// The progress bar of a request: Received → In progress → the answer.
// The answer step shows the real result (Approved, Rejected or Resolved) once there is one.

import { finalStatuses, statusLabels } from '../requestHelpers.js'

export default function RequestProgress({ status }) {
  const isFinal = finalStatuses.includes(status)

  // How far along: 0 = received, 1 = in progress, 2 = answered
  const reached = isFinal ? 2 : status === 'in_progress' ? 1 : 0

  const steps = [
    { label: 'Received' },
    { label: 'In progress' },
    // Before the answer we don't know which one it will be, so we list them all
    { label: isFinal ? statusLabels[status] : 'Approved / Rejected / Resolved', result: isFinal ? status : '' },
  ]

  return (
    <ol className="progress" aria-label={`Status: ${statusLabels[status]}`}>
      {steps.map((step, index) => {
        // "done" = step reached; "current" = the step we are at now
        let className = 'progress-step'
        if (index <= reached) className += ' done'
        if (index === reached) className += ' current'
        if (step.result) className += ` ${step.result}` // e.g. "rejected" turns the last step red

        return (
          <li key={index} className={className}>
            <span className="progress-dot">{index < reached ? '✓' : index + 1}</span>
            <span className="progress-label">{step.label}</span>
          </li>
        )
      })}
    </ol>
  )
}
