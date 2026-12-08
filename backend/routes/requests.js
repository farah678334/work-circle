import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import { anonClient } from '../supabase.js'

const router = Router()

const TYPES = ['complaint', 'suggestion', 'leave', 'it_issue']
const RECIPIENTS = ['hr', 'director', 'department_head']
const STATUSES = ['received', 'in_progress', 'approved', 'rejected', 'resolved']
const DATE = /^\d{4}-\d{2}-\d{2}$/

// what we send back about a request (never the secret fingerprint)
const FIELDS =
  'id, tracking_no, type, recipient, subject, details, is_anonymous, status, leave_start, leave_end, created_at, updated_at'

// 1) Submit a request
router.post('/requests', requireAuth, async (req, res) => {
  const { type, recipient, subject, details, anonymous, leave_start, leave_end } = req.body || {}

  if (!TYPES.includes(type)) {
    return res.status(400).json({ error: 'Choose a type: complaint, suggestion, leave or it_issue' })
  }
  if (!RECIPIENTS.includes(recipient)) {
    return res.status(400).json({ error: 'Choose a recipient: hr, director or department_head' })
  }
  if (!subject || !subject.trim()) {
    return res.status(400).json({ error: 'Subject is required' })
  }
  if (type === 'leave') {
    if (!DATE.test(leave_start || '') || !DATE.test(leave_end || '')) {
      return res.status(400).json({ error: 'A leave request needs leave_start and leave_end like 2026-12-14' })
    }
    if (leave_end < leave_start) {
      return res.status(400).json({ error: 'The end date cannot be before the start date' })
    }
  }

  const { data, error } = await req.supabase.rpc('submit_request', {
    p_type: type,
    p_recipient: recipient,
    p_subject: subject.trim(),
    p_details: (details || '').trim(),
    p_anonymous: !!anonymous,
    p_leave_start: type === 'leave' ? leave_start : null,
    p_leave_end: type === 'leave' ? leave_end : null,
  })
  if (error) return res.status(400).json({ error: error.message })
  res.status(201).json(data) // { tracking_no, secret }  (secret only for anonymous requests)
})

// 2) The requests I sent (anonymous ones are not listed: nobody knows who sent them)
router.get('/requests/mine', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('requests')
    .select(FIELDS)
    .eq('sender_id', req.user.id)
    .order('created_at', { ascending: false })
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 3) The requests sent to me (HR, director, heads of department; staff get an empty list)
router.get('/requests/inbox', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('requests')
    .select(`${FIELDS}, sender:profiles!sender_id(full_name)`)
    .or(`sender_id.is.null,sender_id.neq.${req.user.id}`)
    .order('created_at', { ascending: false })
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 4) One request with its replies
router.get('/requests/:id', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('requests')
    .select(
      `${FIELDS}, sender:profiles!sender_id(full_name),
       updates:request_updates(id, message, new_status, created_at, author:profiles!author_id(full_name))`
    )
    .eq('id', req.params.id)
    .order('created_at', { referencedTable: 'request_updates' })
    .maybeSingle()
  if (error) return res.status(400).json({ error: error.message })
  if (!data) return res.status(404).json({ error: 'Request not found' })
  res.json(data)
})

// 5) Reply to a request (the recipient can also change the status)
router.post('/requests/:id/reply', requireAuth, async (req, res) => {
  const message = (req.body?.message || '').trim()
  const status = req.body?.status || null
  if (!message && !status) {
    return res.status(400).json({ error: 'Write a reply or choose a new status' })
  }
  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Status must be received, in_progress, approved, rejected or resolved' })
  }

  const { error } = await req.supabase.from('request_updates').insert({
    request_id: req.params.id,
    author_id: req.user.id,
    message: message || null,
    new_status: status,
  })
  if (error) {
    if (error.code === '42501') {
      return res.status(403).json({ error: 'You are not allowed to reply or change the status of this request' })
    }
    return res.status(400).json({ error: error.message })
  }
  res.status(201).json({ ok: true })
})

// 6) Follow an anonymous request (public: no login, the secret proves it is yours)
router.post('/requests/track', async (req, res) => {
  const tracking = (req.body?.tracking_no || '').trim().toUpperCase()
  const secret = (req.body?.secret || '').trim()
  if (!tracking || !secret) {
    return res.status(400).json({ error: 'tracking_no and secret are required' })
  }

  const { data, error } = await anonClient.rpc('track_anonymous_request', {
    p_tracking: tracking,
    p_secret: secret,
  })
  if (error) return res.status(400).json({ error: error.message })
  if (!data) {
    return res.status(404).json({ error: 'Request not found. Check the tracking number and the secret.' })
  }
  res.json(data) // { tracking_no, subject, status, updates: [{ message, status, at }] }
})

export default router