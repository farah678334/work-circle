import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { randomUUID } from 'crypto'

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
    .select('*, sender:profiles!sender_id(full_name), file:files!file_id(id, name, size_bytes, mime_type)')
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

// 6) Unread messages per chat: { counts: { "<chatId>": 3 }, total: 5 }
//    A chat with no unread messages is simply missing from "counts".
router.get('/chats/unread', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase.rpc('unread_counts')
  if (error) return res.status(400).json({ error: error.message })

  const counts = {}
  let total = 0
  for (const row of data) {
    counts[row.chat_id] = (counts[row.chat_id] || 0) + row.unread
    total += row.unread
  }
  res.json({ counts, total })
})

// 7) I opened this chat: mark it as read now
//    (Announcements have no member row, so they use the "seen" route instead)
router.post('/chats/:id/read', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('conversation_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', req.params.id)
    .eq('user_id', req.user.id)
    .select('conversation_id')

  if (error) return res.status(400).json({ error: error.message })
  res.json({ ok: true, updated: data.length })
})

// 8) Open the direct chat with another person (create it if it doesn't exist)
router.post('/chats/direct', requireAuth, async (req, res) => {
  const otherId = req.body?.user_id
  if (!otherId) return res.status(400).json({ error: 'user_id is required' })

  const { data, error } = await req.supabase.rpc('get_or_create_direct', {
    p_other: otherId,
  })
  if (error) return res.status(400).json({ error: error.message })

  res.json({ id: data })
})

// 9) Create a group chat with its members
router.post('/chats/group', requireAuth, async (req, res) => {
  const name = (req.body?.name || '').trim()
  const description = (req.body?.description || '').trim() || null
  const memberIds = [...new Set(req.body?.member_ids || [])].filter((id) => id !== req.user.id)

  if (!name) return res.status(400).json({ error: 'Group name is required' })
  if (memberIds.length === 0) {
    return res.status(400).json({ error: 'Choose at least one other person' })
  }

  // we choose the id ourselves, so we can use it right away
  const chatId = randomUUID()

  // 1) the group (the database adds you as its admin)
  const { error } = await req.supabase.from('conversations').insert({
    id: chatId,
    type: 'group',
    name,
    description,
    created_by: req.user.id,
  })
  if (error) return res.status(400).json({ error: error.message })

  // 2) the other people
  const rows = memberIds.map((user_id) => ({ conversation_id: chatId, user_id }))
  const { error: memberError } = await req.supabase.from('conversation_members').insert(rows)
  if (memberError) {
    await req.supabase.from('conversations').delete().eq('id', chatId) // undo the group
    const msg = memberError.code === '23503'
      ? 'One of the people does not exist'
      : memberError.message
    return res.status(400).json({ error: msg })
  }

  res.status(201).json({ id: chatId, name })
})

export default router