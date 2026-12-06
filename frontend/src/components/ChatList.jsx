// The left column of the Chats page: the "New message" button and my chats,
// in three groups. Clicking a chat opens it (its id goes into the address).

import { Link } from 'react-router-dom'

export default function ChatList({ chats, unread, loading, error, openChatId, onNewMessage, onNewGroup }) {
  // Split the chats into the three groups
  const announcements = chats.filter((c) => c.type === 'announcement')
  const teamChats = chats.filter((c) => c.type === 'department' || c.type === 'group')
  const directChats = chats.filter((c) => c.type === 'direct')

  return (
    <aside className="chat-list">
      <div className="chat-list-top">
        <h1>Chats</h1>
      </div>

      <div className="chat-list-actions">
        <button className="primary-button" onClick={onNewMessage}>
          New message
        </button>
        <button className="secondary-button" onClick={onNewGroup}>
          New group
        </button>
      </div>

      {loading && <p className="loading">Loading chats…</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !error && chats.length === 0 && (
        <p className="empty">You have no chats yet.</p>
      )}

      {/* Announcements are pinned at the top */}
      <ChatGroup title="Announcements" chats={announcements} unread={unread} openChatId={openChatId} />
      <ChatGroup title="Departments & groups" chats={teamChats} unread={unread} openChatId={openChatId} />
      <ChatGroup title="Direct messages" chats={directChats} unread={unread} openChatId={openChatId} />
    </aside>
  )
}

// One group: a small heading and its chats. Empty groups are not shown.
function ChatGroup({ title, chats, unread, openChatId }) {
  if (chats.length === 0) return null

  return (
    <div className="chat-group">
      <h2>{title}</h2>
      {chats.map((chat) => {
        const isOpen = chat.id === openChatId
        // No badge on the chat I'm reading right now: I can see its messages
        const count = isOpen ? 0 : unread[chat.id] || 0

        return (
          <Link
            key={chat.id}
            to={`/chats/${chat.id}`}
            className={isOpen ? 'chat-item active' : 'chat-item'}
          >
            {/* display_name = the other person's name for direct chats, the chat name otherwise */}
            <span className="chat-item-name">{chat.display_name}</span>

            {/* Unread badge, e.g. "3". Shows "99+" for very busy chats. */}
            {count > 0 && <span className="badge">{count > 99 ? '99+' : count}</span>}
          </Link>
        )
      })}
    </div>
  )
}
