import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// 1) List my chats (the database only returns the ones I may see)
router.get('/chats', requireAuth, async (req, res) => {
  const { data: chats, error } = await req.supabase
    .from('conversations')
    .select('*')
    .order('created_at')

  if (error) return res.status(400).json({ error: error.message })

  // Direct chats have no name, so use the other person's name
  const directIds = chats.filter((c) => c.type === 'direct').map((c) => c.id)
  const otherNames = {}

  if (directIds.length > 0) {
    const { data: members, error: membersError } = await req.supabase
      .from('conversation_members')
      .select('conversation_id, user_id, profiles!user_id(full_name)')
      .in('conversation_id', directIds)

    if (membersError) return res.status(400).json({ error: membersError.message })

    for (const m of members) {
      if (m.user_id !== req.user.id) {
        otherNames[m.conversation_id] = m.profiles?.full_name
      }
    }
  }

  res.json(
    chats.map((c) => ({
      ...c,
      display_name: c.type === 'direct' ? otherNames[c.id] || 'Direct chat' : c.name,
    }))
  )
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
// 4) Mark a message as seen by me, then return the seen count
router.post('/messages/:id/seen', requireAuth, async (req, res) => {
  // If I already marked it, do nothing (no error, no duplicate)
  const { error } = await req.supabase
    .from('message_reads')
    .upsert(
      { message_id: req.params.id, user_id: req.user.id },
      { onConflict: 'message_id,user_id', ignoreDuplicates: true }
    )

  if (error) {
    const status = error.code === '42501' ? 403 : 400
    return res.status(status).json({ error: error.message })
  }

  return sendSeenInfo(req, res)
})

// 5) Get the seen count without marking anything
router.get('/messages/:id/seen', requireAuth, (req, res) => sendSeenInfo(req, res))

// Shared helper: how many people saw it, out of how many active staff
async function sendSeenInfo(req, res) {
  const { data: seen, error: seenError } = await req.supabase
    .rpc('seen_count', { msg: req.params.id })
  if (seenError) return res.status(400).json({ error: seenError.message })

  const { count: total, error: totalError } = await req.supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('is_active', true)
  if (totalError) return res.status(400).json({ error: totalError.message })

  res.json({ seen_count: seen, total })
}
export default router