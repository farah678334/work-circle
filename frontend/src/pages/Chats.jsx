// Chats page (TCP-13): chat list on the left, the open chat on the right.
// The open chat's id is in the address: /chats/<id>. No id = no chat open yet.

import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { supabase } from '../supabase.js'
import ChatList from '../components/ChatList.jsx'
import ChatWindow from '../components/ChatWindow.jsx'
import StaffPicker from '../components/StaffPicker.jsx'
import AnnouncementBanner from '../components/AnnouncementBanner.jsx'
import GroupForm from '../components/GroupForm.jsx'

export default function Chats() {
  const { chatId } = useParams() // from the address, or undefined
  const navigate = useNavigate()

  const [chats, setChats] = useState([])
  const [unread, setUnread] = useState({}) // { chatId: number of unread messages }
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false) // the "New message" window
  const [groupFormOpen, setGroupFormOpen] = useState(false) // the "New group" window

  // My chats. The backend only returns the chats I'm allowed to see.
  const loadChats = useCallback(async () => {
    try {
      setChats(await apiFetch('/api/chats'))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Unread counts: { counts: { "<chatId>": 3 }, total: 5 }.
  // A chat with nothing unread is missing from "counts".
  const loadUnread = useCallback(async () => {
    try {
      const data = await apiFetch('/api/chats/unread')
      setUnread(data.counts)
    } catch {
      // badges are extra info: if they fail, the chats still work
    }
  }, [])

  // When the page opens: load chats and counts, then listen for new messages
  // in ANY of my chats, so the badges (and new chats) appear live.
  useEffect(() => {
    loadChats()
    loadUnread()

    // No filter: Supabase only sends me messages from chats I may read.
    const channel = supabase
      .channel('my-chats')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        loadUnread()
        loadChats() // someone may have started a new direct chat with me
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadChats, loadUnread])

  // "Try again" after the chat list failed to load
  function retryChats() {
    setLoading(true)
    setError('')
    loadChats()
  }

  // When I switch chats (or go back to the list), get fresh counts
  useEffect(() => {
    loadUnread()
  }, [chatId, loadUnread])

  // ChatWindow calls this after it marked a chat as read: badge back to 0
  const handleRead = useCallback((id) => {
    setUnread((old) => ({ ...old, [id]: 0 }))
  }, [])

  // "New message": open (or create) the direct chat with this person
  async function startDirectChat(person) {
    const { id } = await apiFetch('/api/chats/direct', {
      method: 'POST',
      body: { user_id: person.id },
    })
    await loadChats() // a brand-new chat must be in the list before we open it
    setPickerOpen(false)
    navigate(`/chats/${id}`)
  }

  // "New group": create it, then refresh the list and open it
  // group = { name, description, member_ids } (without me: I'm added automatically)
  async function createGroup(group) {
    const { id } = await apiFetch('/api/chats/group', { method: 'POST', body: group })
    await loadChats()
    setGroupFormOpen(false)
    navigate(`/chats/${id}`)
  }

  // The chat that matches the id in the address (if any)
  const openChat = chats.find((chat) => chat.id === chatId)

  // The Announcements chat, for the banner (everyone has it)
  const announcements = chats.find((chat) => chat.type === 'announcement')

  // "chat-open" tells the phone layout to show the messages instead of the list
  return (
    <div className={chatId ? 'chats-area chat-open' : 'chats-area'}>
      {/* Banner with the newest announcement. Not shown while Announcements
          itself is open: the messages are already on screen there. */}
      {announcements && chatId !== announcements.id && (
        <AnnouncementBanner chat={announcements} isNew={unread[announcements.id] > 0} />
      )}

      <div className="chats-page">
        <ChatList
          chats={chats}
          unread={unread}
          loading={loading}
          error={error}
          onRetry={retryChats}
          openChatId={chatId}
          onNewMessage={() => setPickerOpen(true)}
          onNewGroup={() => setGroupFormOpen(true)}
        />

        {openChat ? (
          // key = chat id: React starts a fresh ChatWindow for every chat,
          // so old messages never show up in the new chat
          <ChatWindow key={openChat.id} chat={openChat} onRead={handleRead} />
        ) : (
          <div className="chat-window chat-placeholder">
            {loading ? '' : chatId && !error ? 'This chat was not found.' : 'Choose a chat to start.'}
          </div>
        )}
      </div>

      {pickerOpen && (
        <StaffPicker onChoose={startDirectChat} onClose={() => setPickerOpen(false)} />
      )}

      {groupFormOpen && (
        <GroupForm onCreate={createGroup} onClose={() => setGroupFormOpen(false)} />
      )}
    </div>
  )
}
