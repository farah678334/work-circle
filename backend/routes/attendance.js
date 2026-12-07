import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

// 1) Check in (calling it twice returns today's same record)
router.post('/attendance/check-in', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase.rpc('check_in')
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 2) Check out
router.post('/attendance/check-out', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase.rpc('check_out')
  if (error) return res.status(400).json({ error: error.message })
  if (!data || !data.id) {
    return res.status(400).json({ error: 'You have not checked in today' })
  }
  res.json(data)
})

// 3) Today's record of the signed-in person (null if not checked in yet)
router.get('/attendance/today', requireAuth, async (req, res) => {
  const { data: settings } = await req.supabase
    .from('organization_settings')
    .select('timezone')
    .eq('id', 1)
    .maybeSingle()
  const timeZone = settings?.timezone || 'Asia/Beirut'
  const today = new Date().toLocaleDateString('en-CA', { timeZone }) // like 2026-12-07

  const { data, error } = await req.supabase
    .from('attendance')
    .select('id, work_date, check_in_at, check_out_at, status, method, note')
    .eq('user_id', req.user.id)
    .eq('work_date', today)
    .maybeSingle()
  if (error) return res.status(400).json({ error: error.message })
  res.json({ date: today, record: data })
})

// 4) My month: the summary (with leave days left) and the day-by-day list
//    GET /api/attendance/me            -> this month
//    GET /api/attendance/me?month=2026-11
router.get('/attendance/me', requireAuth, async (req, res) => {
  const month = req.query.month
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return res.status(400).json({ error: 'Month must look like 2026-12' })
  }

  const { data, error } = await req.supabase.rpc('my_attendance_summary', {
    p_month: month ? `${month}-01` : null,
  })
  if (error) return res.status(400).json({ error: error.message })
  const summary = data[0]

  // the days of that month
  const [y, m] = summary.month_start.split('-').map(Number)
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)

  const { data: days, error: daysError } = await req.supabase
    .from('attendance')
    .select('work_date, check_in_at, check_out_at, status, note')
    .eq('user_id', req.user.id)
    .gte('work_date', summary.month_start)
    .lt('work_date', nextMonth)
    .order('work_date')
  if (daysError) return res.status(400).json({ error: daysError.message })

  res.json({ summary, days })
})

export default router