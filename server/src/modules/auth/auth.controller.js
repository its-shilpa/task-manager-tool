import pool from '../../config/db.js'
import { badRequest, HttpError } from '../../utils/http.js'
import { newPassword } from '../../utils/validate.js'
import { disconnectUser } from '../live/hub.js'
import {
  endSession,
  findUserByEmail,
  findUserById,
  savePassword,
  startSession,
  verifyPassword,
} from './auth.service.js'

// Safe user information to send to React.
const formatUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  position: user.position,
  companyId: user.company_id,
  companyName: user.company_name,
  mustChangePassword: user.must_change_password,
  leadRole: user.lead_role,
})

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body || {}

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    throw badRequest('Email and password are required.')
  }

  const user = await findUserByEmail(email.trim().toLowerCase())
  const passwordMatches = await verifyPassword(password, user?.password_hash)

  // Same answer for unknown, blocked and wrong-password accounts, to avoid
  // revealing which emails are registered.
  if (!user || !user.can_log_in || !passwordMatches) {
    throw new HttpError(401, 'Invalid email or password.')
  }

  startSession(res, user)
  res.json({ success: true, user: formatUser(user) })
}

// POST /api/auth/logout
export function logout(req, res) {
  endSession(res)
  res.json({ success: true })
}

// GET /api/auth/me
export async function getCurrentUser(req, res) {
  res.json({ success: true, user: formatUser(await findUserById(req.user.id)) })
}

// POST /api/auth/change-password
export async function changePassword(req, res) {
  const { currentPassword, newPassword: next } = req.body || {}
  const password = newPassword(next)
  const user = await findUserById(req.user.id)

  if (typeof currentPassword !== 'string' || !(await verifyPassword(currentPassword, user.password_hash))) {
    throw badRequest('Your current password is not correct.')
  }
  if (password === currentPassword) throw badRequest('Choose a password you have not used before.')

  // Logs out every other device, then starts a fresh session on this one.
  startSession(res, await savePassword(pool, user.id, password, false))
  disconnectUser(user.id)
  res.json({ success: true, user: { ...formatUser(user), mustChangePassword: false } })
}
