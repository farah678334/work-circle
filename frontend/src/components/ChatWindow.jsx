// The right column of the Chats page: one open chat.
// TCP-13: show the messages and send new ones (through Farah's backend).
// TCP-14: receive new messages live (Supabase Realtime), without refreshing.
// TCP-21: send a file with a message, and show attached files as small cards.
// TCP-33: a "Video call" button that opens a free Jitsi call for this chat.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import { supabase } from '../supabase.js'
import { MAX_FILE_SIZE, TOO_BIG_MESSAGE, formatSize, openFile } from '../fileHelpers.js'
import FileIcon from './FileIcon.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import EmptyState from './EmptyState.jsx'

// Readable names for the chat types (shown under the chat title)
const typeLabels = {
  announcement: 'Announcements',
  department: 'Department chat',
  group: 'Group chat',
  direct: 'Direct message',
}

// onRead(chatId): tells the Chats page "this chat is read", so its badge goes to 0
export default function ChatWindow({ chat, onRead }) {
  const { user } = useAuth()

  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [text, setText] = useState('')          // what I'm typing
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [seenInfo, setSeenInfo] = useState({})  // { messageId: { seen_count, total } }
  const [chosenFile, setChosenFile] = useState(null) // file waiting to be sent, or null

  const scrollBoxRef = useRef(null)    // the scrolling box of messages
  const fileInputRef = useRef(null)    // the hidden <input type="file">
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

  // Mark this chat as read (its unread badge goes back to 0).
  // Announcements have no "read" mark: each message is marked as "seen"
  // instead (see below), and that is what their badge counts.
  const markAsRead = useCallback(async () => {
    try {
      if (!isAnnouncement) {
        await apiFetch(`/api/chats/${chat.id}/read`, { method: 'POST' })
      }
      onRead(chat.id)
    } catch {
      // not serious: the badge will just be updated later
    }
  }, [chat.id, isAnnouncement, onRead])

  // When the chat opens: load the messages, mark it as read, then listen for new ones live.
  useEffect(() => {
    loadMessages()
    markAsRead()

    // ---- Realtime (TCP-14) ----
    // Ask Supabase: "tell me whenever a new row is INSERTed into the messages
    // table for THIS chat". The database access rules still apply, so I only
    // hear about chats I'm allowed to read.
    const channel = supabase
      .channel(`chat-${chat.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${chat.id}`,
        },
        // The live update has no sender name, so we simply reload the list
        // from the backend (simple and correct for an app our size).
        // I'm looking at this chat, so the new message counts as read.
        () => {
          loadMessages()
          markAsRead()
        }
      )
      .subscribe()

    // Cleanup: runs when I switch chats or leave the page. Stop listening.
    return () => {
      supabase.removeChannel(channel)
    }
  }, [chat.id, loadMessages, markAsRead])

  // "Try again" after the messages failed to load
  function retryMessages() {
    setLoading(true)
    setError('')
    loadMessages()
  }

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

  // The paperclip was used: keep the file until Send is pressed
  function handleFileChosen(event) {
    const file = event.target.files[0]
    event.target.value = '' // so choosing the same file again still works
    if (!file) return

    // Check the 10 MB limit here, before uploading anything
    if (file.size > MAX_FILE_SIZE) {
      setSendError(TOO_BIG_MESSAGE)
      return
    }
    setSendError('')
    setChosenFile(file)
  }

  // Send a message through the backend (never directly to Supabase)
  async function handleSend(event) {
    event.preventDefault() // the form would otherwise reload the page
    if (!text.trim() && !chosenFile) return // nothing to send
    if (sending) return // already sending: never send the same message twice

    setSending(true)
    setSendError('')
    try {
      let newMessage
      if (chosenFile) {
        // With a file: FormData with the file ("file") and the typed text ("body")
        const formData = new FormData()
        formData.append('file', chosenFile)
        formData.append('body', text)
        newMessage = await apiFetch(`/api/chats/${chat.id}/files`, { method: 'POST', body: formData })
      } else {
        // Text only
        newMessage = await apiFetch(`/api/chats/${chat.id}/messages`, {
          method: 'POST',
          body: { body: text },
        })
      }
      setText('')
      setChosenFile(null)
      // My message comes back here AND through Realtime.
      // Only add it if it isn't in the list yet (same id = same message).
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
        <div className="chat-title">
          <h2>{chat.display_name}</h2>
          <span className="chat-type">{typeLabels[chat.type]}</span>
        </div>

        {/* TCP-33: every chat has its own call room name (call_room) from the database */}
        {chat.call_room && (
          <div className="call-box">
            <button type="button" className="secondary-button" onClick={() => startVideoCall(chat.call_room)}>
              Video call
            </button>
            <span className="call-note">Opens a free Jitsi call for this chat.</span>
          </div>
        )}
      </header>

      <div className="messages" ref={scrollBoxRef}>
        {loading && <Loading text="Loading messages…" />}
        {error && <ErrorBox message={error} onRetry={retryMessages} />}
        {!loading && !error && messages.length === 0 && (
          <EmptyState>
            {isAnnouncement ? 'No announcements yet.' : 'No messages yet. Write the first one below.'}
          </EmptyState>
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
              {/* A file message may have no text */}
              {message.body && <p className="message-body">{message.body}</p>}

              {/* Attached file: a small card. Clicking it asks for a 60-second link. */}
              {message.file && (
                <button className="file-card" onClick={() => openFile(message.file.id)}>
                  <FileIcon mimeType={message.file.mime_type} name={message.file.name} />
                  <span className="file-card-text">
                    <span className="file-name">{message.file.name}</span>
                    <span className="file-meta">{formatSize(message.file.size_bytes)} · Open</span>
                  </span>
                </button>
              )}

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
          {sendError && <ErrorBox message={sendError} />}

          {/* The chosen file, shown above the box until it is sent or removed */}
          {chosenFile && (
            <div className="chosen-file">
              <FileIcon mimeType={chosenFile.type} name={chosenFile.name} />
              <span className="file-card-text">
                <span className="file-name">{chosenFile.name}</span>
                <span className="file-meta">{formatSize(chosenFile.size)}</span>
              </span>
              <button type="button" className="text-button" onClick={() => setChosenFile(null)} disabled={sending}>
                Remove
              </button>
            </div>
          )}

          <div className="message-form-row">
            {/* Paperclip: "clicks" the hidden file input. type="button" so it doesn't send. */}
            <button
              type="button"
              className="attach-button"
              onClick={() => fileInputRef.current.click()}
              disabled={sending}
              aria-label="Attach a file"
              title="Attach a file (max 10 MB)"
            >
              📎
            </button>
            <input type="file" ref={fileInputRef} onChange={handleFileChosen} hidden />

            <input
              type="text"
              placeholder={isAnnouncement ? 'Write an announcement for all staff…' : 'Write a message…'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Message"
            />
            <button
              className="primary-button"
              type="submit"
              disabled={sending || (!text.trim() && !chosenFile)}
            >
              {sending ? (chosenFile ? 'Uploading…' : 'Sending…') : 'Send'}
            </button>
          </div>
        </form>
      ) : (
        <p className="read-only-note">Only managers can post announcements.</p>
      )}
    </section>
  )
}

// Open the chat's Jitsi room in a new tab. Everyone in the chat gets the same
// room name, so they all land in the same call. Jitsi is free and needs no account.
// "noopener": the new tab can't control this page (a safety habit for new tabs).
function startVideoCall(callRoom) {
  window.open(`https://meet.jit.si/${encodeURIComponent(callRoom)}`, '_blank', 'noopener')
}

// "14:05" for today, "3 Dec, 14:05" for older messages (Beirut time, like the rest of the app)
function formatTime(isoDate) {
  const date = new Date(isoDate)
  const beirut = { timeZone: 'Asia/Beirut' }
  const time = date.toLocaleTimeString('en-GB', { ...beirut, hour: '2-digit', minute: '2-digit' })
  // Same calendar day in Beirut? ("en-CA" writes dates as YYYY-MM-DD)
  const isToday = date.toLocaleDateString('en-CA', beirut) === new Date().toLocaleDateString('en-CA', beirut)
  if (isToday) return time
  return date.toLocaleDateString('en-GB', { ...beirut, day: 'numeric', month: 'short' }) + ', ' + time
}
