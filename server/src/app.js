import 'dotenv/config'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'

import pool from './config/db.js'
import { errorHandler, notFound } from './utils/http.js'
import {
  authenticate,
  companyScope,
  requirePasswordChanged,
  requireRole,
} from './middleware/auth.middleware.js'
import authRoutes from './modules/auth/auth.routes.js'
import companyRoutes from './modules/companies/companies.routes.js'
import userRoutes from './modules/users/users.routes.js'
import teamRoutes from './modules/teams/teams.routes.js'
import taskRoutes from './modules/tasks/tasks.routes.js'
import chatRoutes from './modules/chat/chat.routes.js'
import notificationRoutes from './modules/notifications/notifications.routes.js'
import dashboardRoutes from './modules/dashboard/dashboard.routes.js'
import liveRoutes from './modules/live/live.routes.js'

const app = express()

// Render puts a proxy in front of the app.
app.set('trust proxy', 1)

// Security headers (blocks foreign scripts, framing, content sniffing...).
app.use(helmet())

// In production the React app and the API share one address, so CORS is not
// used. This is only for calling the API from another local address.
app.use('/api', cors({
  origin: process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}))
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

app.use(express.json({ limit: '50kb' }))
app.use(cookieParser())

// --- Public -----------------------------------------------------------------
// Used by Render. It does not touch the database, so the free database can sleep.
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'TaskFlow API is running' })
})

app.get('/api/health/db', async (req, res) => {
  await pool.query('SELECT 1')
  res.json({ success: true, message: 'Database connected' })
})

app.use('/api/auth', authRoutes)

// --- Everything below needs a login and a non-temporary password ------------
app.use('/api', authenticate, requirePasswordChanged)

app.use('/api/companies', requireRole('super_admin'), companyRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/live', liveRoutes)
app.use('/api/notifications', notificationRoutes)

// --- Everything below works inside ONE company (req.companyId) --------------
app.use('/api/users', companyScope, userRoutes)
app.use('/api/teams', companyScope, teamRoutes)
app.use('/api/tasks', companyScope, taskRoutes)
app.use('/api/chat', companyScope, chatRoutes)

app.use('/api', () => {
  throw notFound('API endpoint not found.')
})

// --- React app ---------------------------------------------------------------
// "npm run build" in the project root creates dist/. Express serves it, and
// every unknown address returns index.html so React Router can handle it.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist')

if (existsSync(dist)) {
  app.use('/assets', express.static(path.join(dist, 'assets'), {
    immutable: true,
    maxAge: '1y',
    fallthrough: false,
  }))
  app.use(express.static(dist))
  app.get('/{*path}', (req, res) => {
    res.set('Cache-Control', 'no-cache')
    res.sendFile(path.join(dist, 'index.html'))
  })
}

app.use(errorHandler)

export default app
