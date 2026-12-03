import { anonClient, clientForUser } from '../supabase.js'

export async function requireAuth(req, res, next) {
  // The token arrives in the header: Authorization: Bearer <token>
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ error: 'Please log in first' })
  }

  // Ask Supabase if the token is real and not expired
  const { data, error } = await anonClient.auth.getUser(token)
  if (error || !data.user) {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }

  req.user = data.user                  // who is calling
  req.supabase = clientForUser(token)   // database connection that acts as them
  next()                                // continue to the route
}