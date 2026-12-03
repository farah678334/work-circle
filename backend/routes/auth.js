import { Router } from 'express'
import { anonClient } from '../supabase.js'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// Login: email + password in, token out
router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body || {}

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' })
  }

  const { data, error } = await anonClient.auth.signInWithPassword({ email, password })
  if (error) {
    return res.status(401).json({ error: 'Wrong email or password' })
  }

  res.json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at: data.session.expires_at,
    user: { id: data.user.id, email: data.user.email },
  })
})

// Who am I: the profile of the logged-in user
router.get('/me', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('profiles')
    .select('*, departments!department_id(name)')
    .eq('id', req.user.id)
    .single()

  if (error) {
    return res.status(400).json({ error: error.message })
  }

  res.json({ ...data, email: req.user.email })
})

export default router