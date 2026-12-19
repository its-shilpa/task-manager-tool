import { Router } from 'express'
import pool, { transaction } from '../../config/db.js'
import { forbidden, HttpError, notFound } from '../../utils/http.js'
import { bool, oneOf, text, uuid } from '../../utils/validate.js'
import { publish } from '../live/hub.js'
import { pushNotification, saveNotification } from '../notifications/notify.js'
import { loadTeam, teamMemberIds } from './teams.service.js'

const router = Router()

const KINDS = ['department', 'project', 'group']
const ROLES = ['manager', 'team_lead', 'member']
const ROLE_LABEL = { manager: 'manager', team_lead: 'team leader', member: 'member' }

// GET /api/teams - admins see all teams, everyone else only their own
router.get('/', async (req, res) => {
  const archived = req.isAdmin && req.query.archived === 'true'
  const { rows } = await pool.query(
    `SELECT t.id, t.kind, t.name, t.description, me.role AS "myRole",
            (SELECT COUNT(*) FROM team_members m JOIN users u ON u.id = m.user_id AND u.is_active
              WHERE m.team_id = t.id)::int AS members,
            (SELECT COALESCE(json_agg(json_build_object('id', u.id, 'name', u.name, 'role', m.role)
                                      ORDER BY m.role, u.name), '[]')
               FROM team_members m JOIN users u ON u.id = m.user_id AND u.is_active
              WHERE m.team_id = t.id AND m.role <> 'member') AS leads,
            k.*
       FROM teams t
       LEFT JOIN team_members me ON me.team_id = t.id AND me.user_id = $2
       CROSS JOIN LATERAL (
         SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed
           FROM tasks WHERE team_id = t.id) k
      WHERE t.company_id = $1 AND t.is_archived = $4 AND ($3 OR me.user_id IS NOT NULL)
      ORDER BY t.kind, LOWER(t.name)`,
    [req.companyId, req.user.id, req.isAdmin, archived]
  )
  res.json({ teams: rows })
})

// POST /api/teams
// Admin: any kind, and may choose the manager. A manager may open a work group.
router.post('/', async (req, res) => {
  const body = req.body || {}
  const kind = oneOf(body.kind, KINDS, 'Type')
  const name = text(body.name, 'Name', { max: 120 })
  const description = text(body.description, 'Description', { max: 1000, required: false })

  if (!req.isAdmin && !(kind === 'group' && req.user.leadRole === 'manager')) throw forbidden()

  let managerId = null
  if (!req.isAdmin) managerId = req.user.id
  else if (body.managerId) managerId = uuid(body.managerId, 'Manager')

  const id = await transaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO teams (company_id, kind, name, description, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [req.companyId, kind, name, description, req.user.id]
    )
    if (managerId) {
      const { rowCount } = await db.query(
        `INSERT INTO team_members (team_id, user_id, company_id, role)
         SELECT $1::uuid, id, company_id, 'manager' FROM users
          WHERE id = $2 AND company_id = $3 AND is_active`,
        [rows[0].id, managerId, req.companyId]
      )
      if (!rowCount) throw notFound('Manager not found.')
      if (managerId !== req.user.id) {
        await saveNotification(db, req.companyId, [managerId],
          `You are now the manager of ${name}`, `/teams/${rows[0].id}`)
      }
    }
    return rows[0].id
  })

  pushNotification([managerId])
  publish({ type: 'team' }, { userIds: [managerId], companyId: req.companyId })
  res.status(201).json({ id })
})

// GET /api/teams/:id - members; progress per person only for people who lead it
router.get('/:id', async (req, res) => {
  const team = await loadTeam(req, req.params.id)
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.position, m.role,
            COUNT(k.id)::int AS total,
            COUNT(k.id) FILTER (WHERE k.status = 'completed')::int AS completed,
            COUNT(k.id) FILTER (WHERE k.status IN ('new', 'accepted', 'active'))::int AS open,
            COUNT(k.id) FILTER (WHERE k.status IN ('new', 'accepted', 'active')
                                  AND k.due_date < CURRENT_DATE)::int AS overdue
       FROM team_members m
       JOIN users u ON u.id = m.user_id AND u.is_active
       LEFT JOIN tasks k ON k.assigned_to = u.id AND k.team_id = m.team_id
      WHERE m.team_id = $1
      GROUP BY u.id, m.role
      ORDER BY m.role = 'member', m.role, u.name`,
    [team.id]
  )
  const members = team.canLead
    ? rows
    : rows.map(({ id, name, position, role }) => ({ id, name, position, role }))
  res.json({ team, members })
})

// PATCH /api/teams/:id
router.patch('/:id', async (req, res) => {
  const team = await loadTeam(req, req.params.id)
  if (!team.canManage) throw forbidden()

  const body = req.body || {}
  const name = 'name' in body ? text(body.name, 'Name', { max: 120 }) : team.name
  const description = 'description' in body
    ? text(body.description, 'Description', { max: 1000, required: false })
    : team.description
  const isArchived = 'isArchived' in body ? bool(body.isArchived, 'Archived') : team.isArchived

  if (isArchived !== team.isArchived && !req.isAdmin) {
    throw forbidden('Only an admin can archive or restore a team.')
  }

  await pool.query(
    `UPDATE teams SET name = $2, description = $3, is_archived = $4, updated_at = NOW() WHERE id = $1`,
    [team.id, name, description, isArchived]
  )
  publish({ type: 'team' }, { userIds: await teamMemberIds(pool, team.id), companyId: req.companyId })
  res.json({ success: true })
})

// Who can the caller add? Admins: the whole company.
// Managers and team leads: people from any team they lead.
const CANDIDATES = `
  SELECT u.id, u.name, u.position FROM users u
   WHERE u.company_id = $1 AND u.is_active
     AND ($2 OR EXISTS (
       SELECT 1 FROM team_members mine
         JOIN teams t ON t.id = mine.team_id AND NOT t.is_archived
         JOIN team_members theirs ON theirs.team_id = mine.team_id
        WHERE mine.user_id = $3 AND mine.role IN ('manager', 'team_lead') AND theirs.user_id = u.id))`

// GET /api/teams/:id/candidates
router.get('/:id/candidates', async (req, res) => {
  const team = await loadTeam(req, req.params.id)
  if (!team.canLead) throw forbidden()
  const { rows } = await pool.query(
    `${CANDIDATES}
       AND NOT EXISTS (SELECT 1 FROM team_members x WHERE x.team_id = $4 AND x.user_id = u.id)
     ORDER BY u.name`,
    [req.companyId, req.isAdmin, req.user.id, team.id]
  )
  res.json({ users: rows })
})

async function currentRole(teamId, userId) {
  const { rows } = await pool.query(
    'SELECT role FROM team_members WHERE team_id = $1 AND user_id = $2',
    [teamId, userId]
  )
  return rows[0]?.role
}

// PUT /api/teams/:id/members/:userId - add a person or change their team role
//   admin: everything | manager: leads and members | team lead: add members
router.put('/:id/members/:userId', async (req, res) => {
  const team = await loadTeam(req, req.params.id, { writable: true })
  const userId = uuid(req.params.userId, 'Person')
  const role = oneOf(req.body?.role ?? 'member', ROLES, 'Team role')
  const before = await currentRole(team.id, userId)

  if (!team.canLead) throw forbidden()
  if (!req.isAdmin && (role === 'manager' || before === 'manager')) {
    throw forbidden('Only an admin can choose managers.')
  }
  if (!team.canManage && (role !== 'member' || before)) {
    throw forbidden('Team leaders can add members, but not change roles.')
  }
  if (before === role) return res.json({ success: true })

  if (!before) {
    const { rowCount } = await pool.query(`${CANDIDATES} AND u.id = $4`, [
      req.companyId, req.isAdmin, req.user.id, userId,
    ])
    if (!rowCount) throw notFound('This person is not available for your team.')
  }

  await transaction(async (db) => {
    await db.query(
      `INSERT INTO team_members (team_id, user_id, company_id, role) VALUES ($1, $2, $3, $4)
       ON CONFLICT (team_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [team.id, userId, req.companyId, role]
    )
    if (userId !== req.user.id) {
      await saveNotification(db, req.companyId, [userId],
        before
          ? `Your role in ${team.name} is now ${ROLE_LABEL[role]}`
          : `You were added to ${team.name} as ${ROLE_LABEL[role]}`,
        `/teams/${team.id}`)
    }
  })
  pushNotification([userId])
  publish({ type: 'team' }, { userIds: await teamMemberIds(pool, team.id), companyId: req.companyId })
  res.json({ success: true })
})

// DELETE /api/teams/:id/members/:userId
router.delete('/:id/members/:userId', async (req, res) => {
  const team = await loadTeam(req, req.params.id, { writable: true })
  const userId = uuid(req.params.userId, 'Person')
  const role = await currentRole(team.id, userId)

  if (!team.canLead) throw forbidden()
  if (!role) throw notFound('This person is not in the team.')
  if (!req.isAdmin && (role === 'manager' || (role === 'team_lead' && !team.canManage))) {
    throw forbidden()
  }

  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS open FROM tasks
      WHERE team_id = $1 AND assigned_to = $2 AND status IN ('new', 'accepted', 'active')`,
    [team.id, userId]
  )
  if (rows[0].open) {
    throw new HttpError(409, `This person still has ${rows[0].open} open task(s) here. Reassign them first.`)
  }

  const memberIds = await teamMemberIds(pool, team.id)
  await pool.query('DELETE FROM team_members WHERE team_id = $1 AND user_id = $2', [team.id, userId])
  publish({ type: 'team' }, { userIds: memberIds, companyId: req.companyId })
  res.json({ success: true })
})

export default router
