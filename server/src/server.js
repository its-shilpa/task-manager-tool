import 'dotenv/config'
import app from './app.js'
import pool from './config/db.js'
import { closeAll } from './modules/live/hub.js'

const PORT = process.env.PORT || 5000

const server = app.listen(PORT, () => {
  console.log(`TaskFlow API running on port ${PORT}`)
})

// Render sends SIGTERM before replacing the app. Finish running requests first.
process.on('SIGTERM', () => {
  closeAll()
  server.close(() => pool.end())
})
