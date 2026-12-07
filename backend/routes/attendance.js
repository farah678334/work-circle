import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import ExcelJS from 'exceljs'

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

// 5) Team attendance today, including who has not checked in
//    HR, director and admin see everyone; a head sees their own department
router.get('/attendance/team', requireAuth, async (req, res) => {
  const { data: me, error: meError } = await req.supabase
    .from('profiles')
    .select('role, department_id')
    .eq('id', req.user.id)
    .single()
  if (meError) return res.status(400).json({ error: meError.message })

  if (!['hr', 'director', 'admin', 'head'].includes(me.role)) {
    return res.status(403).json({
      error: 'Only HR, the director or a head of department can see the team attendance',
    })
  }

  // today's date in the office time zone
  const { data: settings } = await req.supabase
    .from('organization_settings')
    .select('timezone')
    .eq('id', 1)
    .maybeSingle()
  const timeZone = settings?.timezone || 'Asia/Beirut'
  const today = new Date().toLocaleDateString('en-CA', { timeZone })

  // the people
  let peopleQuery = req.supabase
    .from('profiles')
    .select('id, full_name, job_title, department:departments!department_id(id, name)')
    .eq('is_active', true)
    .order('full_name')
  if (me.role === 'head') peopleQuery = peopleQuery.eq('department_id', me.department_id)
  const { data: people, error: peopleError } = await peopleQuery
  if (peopleError) return res.status(400).json({ error: peopleError.message })

  // today's records (the database only returns the ones this person may see)
  const { data: records, error: recordsError } = await req.supabase
    .from('attendance')
    .select('user_id, check_in_at, check_out_at, status')
    .eq('work_date', today)
  if (recordsError) return res.status(400).json({ error: recordsError.message })

  const byUser = Object.fromEntries(records.map((r) => [r.user_id, r]))
  const list = people.map((p) => {
    const r = byUser[p.id]
    return {
      id: p.id,
      full_name: p.full_name,
      job_title: p.job_title,
      department: p.department,
      status: r?.status || 'not_checked_in',
      check_in_at: r?.check_in_at || null,
      check_out_at: r?.check_out_at || null,
    }
  })

  const summary = {
    total: list.length,
    on_time: 0, late: 0, leave: 0, field_visit: 0, absent: 0, not_checked_in: 0,
  }
  for (const p of list) summary[p.status] += 1

  res.json({ date: today, summary, people: list })
})

// 6) Export a month of attendance to Excel
//    GET /api/attendance/export?month=2026-12   (month is optional: default is this month)
router.get('/attendance/export', requireAuth, async (req, res) => {
  const month = req.query.month
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return res.status(400).json({ error: 'Month must look like 2026-12' })
  }

  const { data: me, error: meError } = await req.supabase
    .from('profiles')
    .select('role, department_id')
    .eq('id', req.user.id)
    .single()
  if (meError) return res.status(400).json({ error: meError.message })
  if (!['hr', 'director', 'admin', 'head'].includes(me.role)) {
    return res.status(403).json({
      error: 'Only HR, the director or a head of department can export attendance',
    })
  }

  // office time zone and the month's date range
  const { data: settings } = await req.supabase
    .from('organization_settings')
    .select('timezone')
    .eq('id', 1)
    .maybeSingle()
  const timeZone = settings?.timezone || 'Asia/Beirut'
  const today = new Date().toLocaleDateString('en-CA', { timeZone })
  const monthKey = month || today.slice(0, 7)
  const monthStart = `${monthKey}-01`
  const [y, m] = monthKey.split('-').map(Number)
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)

  // the people
  let peopleQuery = req.supabase
    .from('profiles')
    .select('id, full_name, department:departments!department_id(name)')
    .eq('is_active', true)
    .order('full_name')
  if (me.role === 'head') peopleQuery = peopleQuery.eq('department_id', me.department_id)
  const { data: people, error: peopleError } = await peopleQuery
  if (peopleError) return res.status(400).json({ error: peopleError.message })

  // the month's records
  const { data: records, error: recordsError } = await req.supabase
    .from('attendance')
    .select('user_id, work_date, check_in_at, check_out_at, status, note')
    .gte('work_date', monthStart)
    .lt('work_date', nextMonth)
    .order('work_date')
  if (recordsError) return res.status(400).json({ error: recordsError.message })

  const time = (iso) =>
    iso
      ? new Date(iso).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })
      : ''
  const byId = Object.fromEntries(people.map((p) => [p.id, p]))
  const label = (s) => s.replace('_', ' ')

  const wb = new ExcelJS.Workbook()

  // Sheet 1: one row per person per day
  const sheet = wb.addWorksheet('Attendance')
  sheet.columns = [
    { header: 'Name', key: 'name', width: 24 },
    { header: 'Department', key: 'department', width: 24 },
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Check in', key: 'in', width: 10 },
    { header: 'Check out', key: 'out', width: 10 },
    { header: 'Hours', key: 'hours', width: 8 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Note', key: 'note', width: 30 },
  ]
  sheet.getRow(1).font = { bold: true }

  // Sheet 2: counts per person
  const summary = wb.addWorksheet('Summary')
  summary.columns = [
    { header: 'Name', key: 'name', width: 24 },
    { header: 'Department', key: 'department', width: 24 },
    { header: 'On time', key: 'on_time', width: 10 },
    { header: 'Late', key: 'late', width: 10 },
    { header: 'Leave', key: 'leave', width: 10 },
    { header: 'Field visit', key: 'field_visit', width: 12 },
    { header: 'Absent', key: 'absent', width: 10 },
  ]
  summary.getRow(1).font = { bold: true }

  const counts = {}
  for (const p of people) {
    counts[p.id] = { on_time: 0, late: 0, leave: 0, field_visit: 0, absent: 0 }
  }

  for (const r of records) {
    const p = byId[r.user_id]
    if (!p) continue
    counts[p.id][r.status] += 1
    const hours =
      r.check_in_at && r.check_out_at
        ? Math.round(((new Date(r.check_out_at) - new Date(r.check_in_at)) / 36e5) * 100) / 100
        : ''
    sheet.addRow({
      name: p.full_name,
      department: p.department?.name || '',
      date: r.work_date,
      in: time(r.check_in_at),
      out: time(r.check_out_at),
      hours,
      status: label(r.status),
      note: r.note || '',
    })
  }

  for (const p of people) {
    summary.addRow({ name: p.full_name, department: p.department?.name || '', ...counts[p.id] })
  }

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )
  res.setHeader('Content-Disposition', `attachment; filename="attendance-${monthKey}.xlsx"`)
  await wb.xlsx.write(res)
  res.end()
})

export default router