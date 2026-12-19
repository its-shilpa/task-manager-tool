import { Router } from 'express'
import pool, { transaction } from '../../config/db.js'
import { requireAdmin } from '../../middleware/auth.middleware.js'
import { badRequest, notFound } from '../../utils/http.js'
import { bool, email, oneOf, text, uuid } from '../../utils/validate.js'
import { createTemporaryPassword, savePassword } from '../auth/auth.service.js'
import { disconnectUser } from '../live/hub.js'
import { createUser } from './users.service.js'

const router = Router()
const ROLES = ['company_admin', 'employee']

// GET /api/users/directory - everybody may see who works in the company
router.get('/directory', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, name, position, role FROM users
      WHERE company_id = $1 AND is_active ORDER BY name`,
    [req.companyId]
  )
  res.json({ users: rows })
})

// Everything below: company admin or super admin
router.use(requireAdmin)

// GET /api/users
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.position, u.is_active AS "isActive",
            u.must_change_password AS "passwordPending",
            COALESCE(tm.teams, '[]') AS teams, k.*
       FROM users u
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'role', m.role)
                         ORDER BY t.name) AS teams
           FROM team_members m JOIN teams t ON t.id = m.team_id AND NOT t.is_archived
          WHERE m.user_id = u.id) tm ON TRUE
       CROSS JOIN LATERAL (
         SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
                COUNT(*) FILTER (WHERE status IN ('new', 'accepted', 'active'))::int AS open
           FROM tasks WHERE assigned_to = u.id) k
      WHERE u.company_id = $1
      ORDER BY u.is_active DESC, u.name`,
    [req.companyId]
  )
  res.json({ users: rows })
})

// POST /api/users
router.post('/', async (req, res) => {
  const body = req.body || {}
  const data = {
    companyId: req.companyId,
    name: text(body.name, 'Name', { max: 150 }),
    email: email(body.email),
    role: oneOf(body.role ?? 'employee', ROLES, 'Role'),
    position: text(body.position, 'Job title', { max: 100, required: false }),
  }
  const teamId = body.teamId ? uuid(body.teamId, 'Department') : null

  const created = await transaction(async (db) => {
    const result = await createUser(db, data)
    if (teamId) {
      const { rowCount } = await db.query(
        `INSERT INTO team_members (team_id, user_id, company_id)
         SELECT id, $2::uuid, company_id FROM teams
          WHERE id = $1 AND company_id = $3 AND NOT is_archived`,
        [teamId, result.user.id, req.companyId]
      )
      if (!rowCount) throw notFound('Department not found.')
    }
    return result
  })
  res.status(201).json(created)
})

// Your own role, access and password are never changed from this screen.
async function loadOtherUser(req) {
  const id = uuid(req.params.id, 'User')
  if (id === req.user.id) throw badRequest('You cannot change your own account here.')

  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1 AND company_id = $2', [
    id,
    req.companyId,
  ])
  if (!rows[0]) throw notFound('Person not found.')
  return rows[0]
}

// PATCH /api/users/:id
router.patch('/:id', async (req, res) => {
  const user = await loadOtherUser(req)
  const body = req.body || {}

  const name = 'name' in body ? text(body.name, 'Name', { max: 150 }) : user.name
  const position = 'position' in body
    ? text(body.position, 'Job title', { max: 100, required: false })
    : user.position
  const role = 'role' in body ? oneOf(body.role, ROLES, 'Role') : user.role
  const isActive = 'isActive' in body ? bool(body.isActive, 'Active') : user.is_active

  await pool.query(
    `UPDATE users
        SET name = $2, position = $3, role = $4, is_active = $5::boolean, updated_at = NOW(),
            token_version = token_version + CASE WHEN is_active AND NOT $5::boolean THEN 1 ELSE 0 END
      WHERE id = $1`,
    [user.id, name, position, role, isActive]
  )
  if (role !== user.role || !isActive) disconnectUser(user.id)
  res.json({ success: true })
})

// POST /api/users/:id/reset-password
router.post('/:id/reset-password', async (req, res) => {
  const user = await loadOtherUser(req)
  const temporaryPassword = createTemporaryPassword()
  await savePassword(pool, user.id, temporaryPassword, true)
  disconnectUser(user.id)
  res.json({ user: { name: user.name, email: user.email }, temporaryPassword })
})

export default router
