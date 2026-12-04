import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// 1) List my chats (the database only returns the ones I may see)
router.get('/chats', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('conversations')
    .select('*')
    .order('created_at')

  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 2) Get the messages of one chat, with the sender's name
router.get('/chats/:id/messages', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('messages')
    .select('*, sender:profiles!sender_id(full_name)')
    .eq('conversation_id', req.params.id)
    .is('deleted_at', null)
    .order('created_at')

  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 3) Send a message
router.post('/chats/:id/messages', requireAuth, async (req, res) => {
  const body = (req.body?.body || '').trim()
  if (!body) return res.status(400).json({ error: 'Message cannot be empty' })

  const { data, error } = await req.supabase
    .from('messages')
    .insert({
      conversation_id: req.params.id,
      sender_id: req.user.id,
      body,
    })
    .select('*, sender:profiles!sender_id(full_name)')
    .single()

  if (error) {
    // 42501 means the database access rules refused it
    const status = error.code === '42501' ? 403 : 400
    return res.status(status).json({ error: error.message })
  }
  res.status(201).json(data)
})

export default router