// TCP-18: a banner at the top of the Chats page with the newest announcement,
// who posted it, and "Seen by X of Y". Clicking "Open" goes to Announcements.

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { supabase } from '../supabase.js'

// chat = the Announcements chat; isNew = it has announcements I haven't seen yet
export default function AnnouncementBanner({ chat, isNew }) {
  const [latest, setLatest] = useState(null) // the newest announcement, or null
  const [seen, setSeen] = useState(null)     // { seen_count, total }

  // Get the newest announcement and its seen count.
  // GET (not POST) on /seen: showing it in the banner does NOT mark it as seen;
  // it is marked when the person actually opens Announcements.
  const loadLatest = useCallback(async () => {
    try {
      const messages = await apiFetch(`/api/chats/${chat.id}/messages`)
      const newest = messages[messages.length - 1] // oldest first, so the last one
      setLatest(newest || null)
      if (newest) {
        setSeen(await apiFetch(`/api/messages/${newest.id}/seen`))
      }
    } catch {
      setLatest(null) // the banner is extra: if it fails, just don't show it
    }
  }, [chat.id])

  // Load it once, then reload live whenever a new announcement is posted
  useEffect(() => {
    loadLatest()

    const channel = supabase
      .channel('announcement-banner')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${chat.id}`,
        },
        () => loadLatest()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [chat.id, loadLatest])

  // No announcements yet: no banner
  if (!latest) return null

  return (
    <div className={isNew ? 'announcement-banner new' : 'announcement-banner'}>
      <div className="banner-text">
        <div className="banner-top">
          <span className="banner-label">{isNew ? 'New announcement' : 'Latest announcement'}</span>
          <span className="banner-meta">
            {latest.sender?.full_name || 'Unknown'} · {formatDate(latest.created_at)}
          </span>
        </div>
        {/* Long announcements are cut to 2 lines here (see .banner-body in index.css) */}
        {/* A file-only announcement has no text: show the file name instead */}
        <p className="banner-body">{latest.body || (latest.file && `📎 ${latest.file.name}`)}</p>
        {seen && (
          <span className="seen">
            Seen by {seen.seen_count} of {seen.total}
          </span>
        )}
      </div>

      <Link to={`/chats/${chat.id}`} className="primary-button banner-open">
        Open
      </Link>
    </div>
  )
}

// "Today, 14:05" or "3 Dec, 14:05" (Beirut time, like the rest of the app)
function formatDate(isoDate) {
  const date = new Date(isoDate)
  const beirut = { timeZone: 'Asia/Beirut' }
  const time = date.toLocaleTimeString('en-GB', { ...beirut, hour: '2-digit', minute: '2-digit' })
  const isToday = date.toLocaleDateString('en-CA', beirut) === new Date().toLocaleDateString('en-CA', beirut)
  if (isToday) return `Today, ${time}`
  return date.toLocaleDateString('en-GB', { ...beirut, day: 'numeric', month: 'short' }) + ', ' + time
}
