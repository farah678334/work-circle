// The left column of the Chats page: the "New message" button and my chats,
// in three groups. Clicking a chat opens it (its id goes into the address).

import { Link } from 'react-router-dom'

export default function ChatList({ chats, loading, error, openChatId, onNewMessage }) {
  // Split the chats into the three groups
  const announcements = chats.filter((c) => c.type === 'announcement')
  const teamChats = chats.filter((c) => c.type === 'department' || c.type === 'group')
  const directChats = chats.filter((c) => c.type === 'direct')

  return (
    <aside className="chat-list">
      <div className="chat-list-top">
        <h1>Chats</h1>
        <button className="primary-button" onClick={onNewMessage}>
          New message
        </button>
      </div>

      {loading && <p className="loading">Loading chats…</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !error && chats.length === 0 && (
        <p className="empty">You have no chats yet.</p>
      )}

      {/* Announcements are pinned at the top */}
      <ChatGroup title="Announcements" chats={announcements} openChatId={openChatId} />
      <ChatGroup title="Departments & groups" chats={teamChats} openChatId={openChatId} />
      <ChatGroup title="Direct messages" chats={directChats} openChatId={openChatId} />
    </aside>
  )
}

// One group: a small heading and its chats. Empty groups are not shown.
function ChatGroup({ title, chats, openChatId }) {
  if (chats.length === 0) return null

  return (
    <div className="chat-group">
      <h2>{title}</h2>
      {chats.map((chat) => (
        <Link
          key={chat.id}
          to={`/chats/${chat.id}`}
          className={chat.id === openChatId ? 'chat-item active' : 'chat-item'}
        >
          {/* display_name = the other person's name for direct chats, the chat name otherwise */}
          <span className="chat-item-name">{chat.display_name}</span>

          {/* TODO (Farah's unread-counts route, coming next): show a badge here, e.g.
              {chat.unread_count > 0 && <span className="badge">{chat.unread_count}</span>} */}
        </Link>
      ))}
    </div>
  )
}
