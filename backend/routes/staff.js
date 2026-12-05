import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// List of active staff, for the "New chat" and "New group" pickers
router.get('/staff', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('profiles')
    .select('id, full_name, job_title, department:departments!department_id(id, name)')
    .eq('is_active', true)
    .order('full_name')

  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

export default router