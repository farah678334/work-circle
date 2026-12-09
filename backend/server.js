import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import authRoutes from './routes/auth.js'
import chatRoutes from './routes/chats.js'
import staffRoutes from './routes/staff.js'
import fileRoutes from './routes/files.js'
import attendanceRoutes from './routes/attendance.js'
import requestRoutes from './routes/requests.js'

const app = express()

// Websites allowed to call this server: the local app, plus the deployed frontend
// (set FRONTEND_URL on the host; for several, separate them with commas)
const allowedOrigins = [
  'http://localhost:5173',
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map((s) => s.trim()) : []),
]
app.use(cors({ origin: allowedOrigins, exposedHeaders: ['Content-Disposition'] }))
app.use(express.json())

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' })
})

app.use('/api', authRoutes)
app.use('/api', chatRoutes)
app.use('/api', staffRoutes)
app.use('/api', fileRoutes)
app.use('/api', attendanceRoutes)
app.use('/api', requestRoutes)

const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})