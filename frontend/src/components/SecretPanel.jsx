// TCP-31: shown once after sending an ANONYMOUS request.
// The secret code is never stored in a readable way, so this is the only
// moment anyone can see it. The window only closes with "I've saved it".

import { useState } from 'react'
import ErrorBox from './ErrorBox.jsx'

export default function SecretPanel({ trackingNo, secret, onDone }) {
  const [copied, setCopied] = useState('') // which button was just used
  const [copyError, setCopyError] = useState('')

  // Put text on the clipboard (works on http://localhost and on https sites)
  async function copy(text, which) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(which)
      setCopyError('')
    } catch {
      setCopyError('Copying did not work. Please select the code and copy it by hand.')
    }
  }

  const both = `Tracking number: ${trackingNo}\nSecret code: ${secret}`

  return (
    // No onClick on the backdrop: clicking outside must NOT close it by accident
    <div className="modal-backdrop">
      <div className="modal secret-panel" role="dialog" aria-modal="true" aria-labelledby="secret-title">
        <h2 id="secret-title">Your anonymous request was sent</h2>
        <p className="warning">
          Save this code now. It is shown only once and we cannot recover it.
        </p>

        <div className="secret-field">
          <span className="field-label">Tracking number</span>
          <div className="secret-row">
            <code>{trackingNo}</code>
            <button type="button" className="secondary-button" onClick={() => copy(trackingNo, 'number')}>
              {copied === 'number' ? 'Copied ✓' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="secret-field">
          <span className="field-label">Secret code</span>
          <div className="secret-row">
            <code>{secret}</code>
            <button type="button" className="secondary-button" onClick={() => copy(secret, 'secret')}>
              {copied === 'secret' ? 'Copied ✓' : 'Copy'}
            </button>
          </div>
        </div>

        <button type="button" className="secondary-button" onClick={() => copy(both, 'both')}>
          {copied === 'both' ? 'Both copied ✓' : 'Copy both'}
        </button>

        {copyError && <ErrorBox message={copyError} />}

        <p className="secret-help">
          To follow your request, open "Track an anonymous request" and enter both.
        </p>

        <button type="button" className="primary-button" onClick={onDone}>
          I've saved it
        </button>
      </div>
    </div>
  )
}
