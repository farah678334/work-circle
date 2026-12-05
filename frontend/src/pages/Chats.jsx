// Chats page (TCP-13): chat list on the left, the open chat on the right.
// The open chat's id is in the address: /chats/<id>. No id = no chat open yet.

import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import ChatList from '../components/ChatList.jsx'
import ChatWindow from '../components/ChatWindow.jsx'
import StaffPicker from '../components/StaffPicker.jsx'

export default function Chats() {
  const { chatId } = useParams() // from the address, or undefined

  const [chats, setChats] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false) // the "New message" window

  // Load my chats once, when the page opens.
  // The backend only returns the chats I'm allowed to see.
  useEffect(() => {
    apiFetch('/api/chats')
      .then((data) => setChats(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  // The chat that matches the id in the address (if any)
  const openChat = chats.find((chat) => chat.id === chatId)

  // "chat-open" tells the phone layout to show the messages instead of the list
  return (
    <div className={chatId ? 'chats-page chat-open' : 'chats-page'}>
      <ChatList
        chats={chats}
        loading={loading}
        error={error}
        openChatId={chatId}
        onNewMessage={() => setPickerOpen(true)}
      />

      {openChat ? (
        // key = chat id: React starts a fresh ChatWindow for every chat,
        // so old messages never show up in the new chat
        <ChatWindow key={openChat.id} chat={openChat} />
      ) : (
        <div className="chat-window chat-placeholder">
          {chatId && !loading ? 'This chat was not found.' : 'Choose a chat to start.'}
        </div>
      )}

      {pickerOpen && <StaffPicker onClose={() => setPickerOpen(false)} />}
    </div>
  )
}
