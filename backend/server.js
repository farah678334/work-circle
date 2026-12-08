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

app.use(cors())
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