// TCP-37: a friendly error message with a "Try again" button.
// onRetry is optional: without it, only the message is shown.

export default function ErrorBox({ message, onRetry }) {
  return (
    // role="alert": screen readers read it out straight away
    <div className="error error-box" role="alert">
      <span>{message || 'Something went wrong. Please try again.'}</span>
      {onRetry && (
        <button type="button" className="secondary-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
