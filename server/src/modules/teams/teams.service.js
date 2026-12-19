import pool from '../../config/db.js'
import { badRequest, notFound } from '../../utils/http.js'
import { uuid } from '../../utils/validate.js'

// Load a team and work out what the caller may do in it.
//   canLead   -> admin, manager, team lead: assign tasks, add members, see progress
//   canManage -> admin, manager: also edit the team and choose team leads
// People outside the team get "not found", so they cannot even learn it exists.
export async function loadTeam(req, teamId, { writable = false } = {}) {
  const { rows } = await pool.query(
    `SELECT t.id, t.kind, t.name, t.description, t.is_archived AS "isArchived", m.role AS "myRole"
       FROM teams t
       LEFT JOIN team_members m ON m.team_id = t.id AND m.user_id = $3
      WHERE t.id = $1 AND t.company_id = $2`,
    [uuid(teamId, 'Team'), req.companyId, req.user.id]
  )
  const team = rows[0]
  if (!team || (!req.isAdmin && (!team.myRole || team.isArchived))) throw notFound('Team not found.')
  if (writable && team.isArchived) throw badRequest('This team is archived. Restore it first.')

  team.canManage = req.isAdmin || team.myRole === 'manager'
  team.canLead = team.canManage || team.myRole === 'team_lead'
  return team
}

export async function teamMemberIds(db, teamId) {
  const { rows } = await db.query('SELECT user_id FROM team_members WHERE team_id = $1', [teamId])
  return rows.map((row) => row.user_id)
}
