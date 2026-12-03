import { createClient } from '@supabase/supabase-js'

const options = {
  auth: { persistSession: false, autoRefreshToken: false },
}

// A connection with no user. Used for login and public routes.
export const anonClient = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  options
)

// A connection that acts as the logged-in user, so Roaa's access rules still apply.
// We use it in Task 5.
export function clientForUser(token) {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    { ...options, global: { headers: { Authorization: `Bearer ${token}` } } }
  )
}