import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pool from '../../config/db.js'

const JWT_SECRET = process.env.JWT_SECRET
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m'

// However active someone is, they log in again after this many seconds.
const MAX_SESSION_SECONDS = 12 * 60 * 60

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters.')
}

const COOKIE_NAME = 'taskflow_access_token'
const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it
  secure: process.env.NODE_ENV === 'production', // HTTPS only on Render
  sameSite: 'lax', // other websites cannot send it with their requests
  path: '/',
}

// can_log_in is false when the person OR their whole company is blocked.
// lead_role is the highest role the person has in any team.
const USER_SELECT = `
  SELECT u.id, u.company_id, u.name, u.email, u.password_hash, u.role, u.position,
         u.must_change_password, u.token_version, c.name AS company_name,
         (u.is_active AND (u.role = 'super_admin' OR c.status = 'active')) AS can_log_in,
         (SELECT MIN(m.role) FROM team_members m
            JOIN teams t ON t.id = m.team_id AND NOT t.is_archived
           WHERE m.user_id = u.id AND m.role IN ('manager', 'team_lead')) AS lead_role
    FROM users u
    LEFT JOIN companies c ON c.id = u.company_id`

export async function findUserByEmail(email) {
  const { rows } = await pool.query(`${USER_SELECT} WHERE u.email = $1`, [email])
  return rows[0] || null
}

export async function findUserById(id) {
  const { rows } = await pool.query(`${USER_SELECT} WHERE u.id = $1`, [id])
  return rows[0] || null
}

export const hashPassword = (password) => bcrypt.hash(password, 12)

// Compare against a dummy hash when the email is unknown, so the answer takes
// equally long and nobody can find out which emails are registered.
const dummyHash = bcrypt.hashSync(randomBytes(16).toString('hex'), 12)
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash || dummyHash)

export const createTemporaryPassword = () => randomBytes(12).toString('base64url')

export function verifyAccessToken(token) {
  const decoded = jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: 'taskflow-api',
    audience: 'taskflow-client',
  })
  if (!(Date.now() / 1000 - decoded.loginAt < MAX_SESSION_SECONDS)) {
    throw new Error('Session is too old.')
  }
  return decoded
}

// Create the signed token and store it in the cookie.
export function startSession(res, user, loginAt = Math.floor(Date.now() / 1000)) {
  const token = jwt.sign({ ver: user.token_version, loginAt }, JWT_SECRET, {
    subject: user.id,
    expiresIn: JWT_EXPIRES_IN,
    issuer: 'taskflow-api',
    audience: 'taskflow-client',
  })
  const { iat, exp } = jwt.decode(token)
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: (exp - iat) * 1000 })
}

// Someone who is working should not be logged out in the middle of it.
export function renewSessionIfNeeded(res, user, { iat, exp, loginAt }) {
  if (Date.now() / 1000 - iat > (exp - iat) / 3) startSession(res, user, loginAt)
}

export const endSession = (res) => res.clearCookie(COOKIE_NAME, cookieOptions)

// Raising token_version cancels every existing login of this person.
export async function savePassword(db, userId, password, mustChange) {
  const { rows } = await db.query(
    `UPDATE users
        SET password_hash = $2, must_change_password = $3,
            token_version = token_version + 1, updated_at = NOW()
      WHERE id = $1
      RETURNING id, token_version`,
    [userId, await hashPassword(password), mustChange]
  )
  return rows[0]
}
