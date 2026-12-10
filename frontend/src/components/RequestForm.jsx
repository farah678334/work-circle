// TCP-31: the "New request" form. Complaint, suggestion, leave request or IT issue,
// sent to HR, the director or my head of department, with or without my name.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import { allowedRecipients, recipientLabels, typeLabels } from '../requestHelpers.js'
import SecretPanel from './SecretPanel.jsx'
import ErrorBox from './ErrorBox.jsx'

// onSent(trackingNo): called after a NORMAL request was sent.
// (Anonymous requests show the secret code here first.)
export default function RequestForm({ onSent }) {
  const { user } = useAuth()

  const [type, setType] = useState('complaint')
  const [recipient, setRecipient] = useState('hr')
  const [subject, setSubject] = useState('')
  const [details, setDetails] = useState('')
  const [leaveStart, setLeaveStart] = useState('')
  const [leaveEnd, setLeaveEnd] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [secretResult, setSecretResult] = useState(null) // { tracking_no, secret } after an anonymous send

  const isLeave = type === 'leave'

  // "My head of department" only makes sense if I belong to a department
  const recipients = allowedRecipients(type).filter(
    (option) => option !== 'department_head' || user.department_id
  )

  // Changing the type can make the chosen recipient impossible: pick the first allowed one
  function chooseType(newType) {
    setType(newType)
    const allowed = allowedRecipients(newType)
    if (!allowed.includes(recipient)) setRecipient(allowed[0])
    setError('')
  }

  function resetForm() {
    setSubject('')
    setDetails('')
    setLeaveStart('')
    setLeaveEnd('')
    setAnonymous(false)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (sending) return // already sending: never send the same request twice
    setError('')

    // Quick checks here; the server checks everything again
    if (!subject.trim()) return setError('Please write a subject.')
    if (isLeave && (!leaveStart || !leaveEnd)) return setError('Please choose the first and last day of your leave.')
    if (isLeave && leaveEnd < leaveStart) return setError('The last day cannot be before the first day.')

    setSending(true)
    try {
      const result = await apiFetch('/api/requests', {
        method: 'POST',
        body: {
          type,
          recipient,
          subject: subject.trim(),
          details: details.trim(),
          anonymous: !isLeave && anonymous, // leave requests are never anonymous
          leave_start: isLeave ? leaveStart : null,
          leave_end: isLeave ? leaveEnd : null,
        },
      })
      // result = { tracking_no, secret }. secret is only there for anonymous requests.
      resetForm()
      if (result.secret) {
        setSecretResult(result)
      } else {
        onSent(result.tracking_no)
      }
    } catch (err) {
      setError(err.message) // e.g. "Leave requests cannot be anonymous"
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="request-form" onSubmit={handleSubmit}>
      {/* 1) What kind of request */}
      <span className="field-label">Type</span>
      <div className="type-picker">
        {Object.keys(typeLabels).map((value) => (
          <button
            key={value}
            type="button" // not "submit": choosing a type must not send the form
            className={type === value ? 'type-option active' : 'type-option'}
            aria-pressed={type === value}
            onClick={() => chooseType(value)}
          >
            {typeLabels[value]}
          </button>
        ))}
      </div>

      {/* 2) Who receives it */}
      <label className="field-label" htmlFor="recipient">Send to</label>
      <select
        id="recipient"
        className="search"
        value={recipient}
        onChange={(e) => setRecipient(e.target.value)}
        disabled={type === 'it_issue'} // locked to HR
      >
        {recipients.map((value) => (
          <option key={value} value={value}>
            {recipientLabels[value]}
          </option>
        ))}
      </select>
      {type === 'it_issue' && <span className="field-hint">IT issues always go to HR.</span>}

      {/* 3) The request itself */}
      <label className="field-label" htmlFor="subject">Subject</label>
      <input
        id="subject"
        className="search"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder={isLeave ? 'e.g. Family event' : 'A short title'}
        maxLength={150}
      />

      {isLeave && (
        <div className="date-row">
          <div>
            <label className="field-label" htmlFor="leave-start">First day</label>
            <input
              id="leave-start"
              type="date"
              className="search"
              value={leaveStart}
              onChange={(e) => setLeaveStart(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="leave-end">Last day</label>
            <input
              id="leave-end"
              type="date"
              className="search"
              value={leaveEnd}
              min={leaveStart || undefined} // the calendar won't offer days before the start
              onChange={(e) => setLeaveEnd(e.target.value)}
            />
          </div>
        </div>
      )}

      <label className="field-label" htmlFor="details">Details</label>
      <textarea
        id="details"
        className="search"
        rows={5}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        placeholder="Explain what happened or what you need"
      />

      {/* 4) Anonymous: not possible for leave (HR must know whose leave it is) */}
      {!isLeave && (
        <label className="anonymous-toggle">
          <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
          <span>
            <strong>Send anonymously</strong>
            <span className="field-hint">
              Your name is not saved. You'll get a tracking number and a secret code to follow it.
            </span>
          </span>
        </label>
      )}

      {error && <ErrorBox message={error} />}

      <button type="submit" className="primary-button send-request" disabled={sending}>
        {sending ? 'Sending…' : anonymous && !isLeave ? 'Send anonymously' : 'Send request'}
      </button>

      {/* Anonymous requests are not in "My requests": they are followed here */}
      <Link to="/track" className="track-link">
        Already sent an anonymous request? Track it with your code →
      </Link>

      {secretResult && (
        <SecretPanel
          trackingNo={secretResult.tracking_no}
          secret={secretResult.secret}
          onDone={() => setSecretResult(null)}
        />
      )}
    </form>
  )
}
