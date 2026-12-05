// The Supabase client. We use it ONLY to receive live updates (Realtime).
// Everything else (login, reading and sending messages) goes through Farah's backend.

import { createClient } from '@supabase/supabase-js'
import { getToken, getRefreshToken } from './api.js'

// Both values come from frontend/.env. The publishable key is safe in the browser:
// the database access rules decide what each logged-in user may see.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,   // our tokens already live in localStorage (see api.js)
      autoRefreshToken: false, // the backend login decides how long a login lasts
    },
  }
)

// Give Supabase the tokens from the backend login, so Realtime knows WHO is
// listening and only sends the messages that this user is allowed to read.
export async function startRealtimeSession() {
  const access_token = getToken()
  const refresh_token = getRefreshToken()
  if (!access_token || !refresh_token) return

  const { error } = await supabase.auth.setSession({ access_token, refresh_token })
  if (error) {
    // Not fatal: the app still works, only live updates are missing.
    console.warn('Live updates are off:', error.message)
    return
  }

  // Hand the token to Realtime right away. Without this, a chat opened very
  // quickly could start listening as "anonymous" and receive nothing.
  await supabase.realtime.setAuth(access_token)
}

// On logout: forget the session so nothing more is received.
export async function endRealtimeSession() {
  await supabase.removeAllChannels()
  await supabase.auth.signOut({ scope: 'local' }) // local = this browser only
}
