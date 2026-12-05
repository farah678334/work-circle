// The right column of the Chats page: one open chat.
// TCP-13: show the messages and send new ones (through Farah's backend).

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'

// Readable names for the chat types (shown under the chat title)
const typeLabels = {
  announcement: 'Announcements',
  department: 'Department chat',
  group: 'Group chat',
  direct: 'Direct message',
}

export default function ChatWindow({ chat }) {
  const { user } = useAuth()

  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [text, setText] = useState('')          // what I'm typing
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [seenInfo, setSeenInfo] = useState({})  // { messageId: { seen_count, total } }

  const scrollBoxRef = useRef(null)    // the scrolling box of messages
  const markedSeenRef = useRef(new Set()) // announcement ids we already marked as seen

  const isAnnouncement = chat.type === 'announcement'
  // Staff can't post announcements; head, hr, director and admin can.
  const canPost = !(isAnnouncement && user.role === 'staff')

  // Load this chat's messages (oldest first) from the backend.
  // useCallback keeps the same function between renders, so the effects below
  // don't run again for no reason.
  const loadMessages = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/chats/${chat.id}/messages`)
      setMessages(data)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [chat.id])

  // When the chat opens: load the messages.
  useEffect(() => {
    loadMessages()

    // TODO (Farah's "mark chat as read" route, coming next): call it here,
    // so the unread badge for this chat goes back to 0 when it is opened.
  }, [loadMessages])

  // Scroll to the newest message whenever the list changes
  useEffect(() => {
    const box = scrollBoxRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [messages])

  // Announcements: mark each shown message as seen and get "Seen by X of Y"
  useEffect(() => {
    if (!isAnnouncement) return

    for (const message of messages) {
      if (markedSeenRef.current.has(message.id)) continue // already done
      markedSeenRef.current.add(message.id)

      apiFetch(`/api/messages/${message.id}/seen`, { method: 'POST' })
        .then((info) => setSeenInfo((old) => ({ ...old, [message.id]: info })))
        .catch(() => {}) // the count is extra info; ignore errors here
    }
  }, [messages, isAnnouncement])

  // Send a message through the backend (never directly to Supabase)
  async function handleSend(event) {
    event.preventDefault() // the form would otherwise reload the page
    if (!text.trim()) return

    setSending(true)
    setSendError('')
    try {
      const newMessage = await apiFetch(`/api/chats/${chat.id}/messages`, {
        method: 'POST',
        body: { body: text },
      })
      setText('')
      // Add my message to the list (only if it isn't there yet: same id = same message)
      setMessages((old) =>
        old.some((m) => m.id === newMessage.id) ? old : [...old, newMessage]
      )
    } catch (err) {
      // e.g. 403 "not allowed" from the backend: show its message
      setSendError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="chat-window">
      <header className="chat-header">
        {/* Back button: only visible on phones (see index.css) */}
        <Link to="/chats" className="back-button">
          ← Back
        </Link>
        <div>
          <h2>{chat.display_name}</h2>
          <span className="chat-type">{typeLabels[chat.type]}</span>
        </div>
      </header>

      <div className="messages" ref={scrollBoxRef}>
        {loading && <p className="loading">Loading messages…</p>}
        {error && <p className="error">{error}</p>}
        {!loading && !error && messages.length === 0 && (
          <p className="empty">No messages yet.</p>
        )}

        {messages.map((message) => {
          const isMine = message.sender_id === user.id
          const seen = seenInfo[message.id]
          return (
            <div key={message.id} className={isMine ? 'message mine' : 'message'}>
              <div className="message-meta">
                <strong>{isMine ? 'You' : message.sender?.full_name || 'Unknown'}</strong>
                <span>{formatTime(message.created_at)}</span>
              </div>
              <p className="message-body">{message.body}</p>
              {isAnnouncement && seen && (
                <div className="seen">
                  Seen by {seen.seen_count} of {seen.total}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {canPost ? (
        // A form: pressing Enter in the box submits it, same as clicking Send
        <form className="message-form" onSubmit={handleSend}>
          {sendError && <p className="error">{sendError}</p>}
          <div className="message-form-row">
            <input
              type="text"
              placeholder="Write a message…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Message"
            />
            <button className="primary-button" type="submit" disabled={sending || !text.trim()}>
              {sending ? 'Sending…' : 'Send'}
            </button>
          </div>
        </form>
      ) : (
        <p className="read-only-note">Only managers can post announcements.</p>
      )}
    </section>
  )
}

// "14:05" for today, "3 Dec, 14:05" for older messages
function formatTime(isoDate) {
  const date = new Date(isoDate)
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const isToday = date.toDateString() === new Date().toDateString()
  if (isToday) return time
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + time
}
