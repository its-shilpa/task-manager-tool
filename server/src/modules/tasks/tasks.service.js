import pool from '../../config/db.js'
import { badRequest, notFound } from '../../utils/http.js'
import { uuid } from '../../utils/validate.js'

export const STATUSES = ['new', 'accepted', 'active', 'completed', 'failed']
export const PRIORITIES = ['low', 'medium', 'high', 'urgent']
export const isFinished = (status) => status === 'completed' || status === 'failed'

// What the assigned person can do. Managers can reopen finished tasks.
export const NEXT_STATUS = {
  new: ['accepted'],
  accepted: ['active'],
  active: ['completed', 'failed'],
  completed: [],
  failed: [],
}

// Shared by the list, the detail page and the dashboards.
// $1 company, $2 caller, $3 caller is admin
export const TASK_FROM = `
  FROM tasks k
  LEFT JOIN users a ON a.id = k.assigned_to
  JOIN users c ON c.id = k.created_by
  LEFT JOIN teams t ON t.id = k.team_id
  LEFT JOIN team_members me ON me.team_id = k.team_id AND me.user_id = $2`

export const TASK_COLUMNS = `
  k.id, k.title, k.description, k.category, k.priority, k.status,
  k.due_date AS "dueDate", k.created_at AS "createdAt", k.completed_at AS "completedAt",
  k.assigned_to AS "assigneeId", a.name AS "assigneeName",
  k.created_by AS "creatorId", c.name AS "creatorName",
  k.team_id AS "teamId", t.name AS "teamName", t.kind AS "teamKind",
  (k.status IN ('new', 'accepted', 'active') AND k.due_date < CURRENT_DATE) AS overdue,
  ($3 OR COALESCE(me.role IN ('manager', 'team_lead'), FALSE)) AS "canManage"`

// Admins see everything, others their own tasks and the tasks of their teams.
export const TASK_VISIBLE = `
  k.company_id = $1 AND ($3 OR k.assigned_to = $2 OR me.user_id IS NOT NULL)`

export const taskParams = (req) => [req.companyId, req.user.id, req.isAdmin]

export async function loadTask(req, id) {
  const { rows } = await pool.query(
    `SELECT ${TASK_COLUMNS} ${TASK_FROM} WHERE ${TASK_VISIBLE} AND k.id = $4`,
    [...taskParams(req), uuid(id, 'Task')]
  )
  if (!rows[0]) throw notFound('Task not found.')
  return rows[0]
}

// The person must be active, in the company and (for team tasks) in the team.
// A team lead cannot give work to the manager above them.
export async function checkAssignee(req, assigneeId, team) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, m.role AS team_role
       FROM users u
       LEFT JOIN team_members m ON m.user_id = u.id AND m.team_id = $3
      WHERE u.id = $1 AND u.company_id = $2 AND u.is_active`,
    [uuid(assigneeId, 'Assigned person'), req.companyId, team?.id ?? null]
  )
  const person = rows[0]
  if (!person) throw notFound('The assigned person was not found.')
  if (team && !person.team_role) throw badRequest(`${person.name} is not a member of ${team.name}.`)
  if (team && !team.canManage && person.team_role === 'manager') {
    throw badRequest('A team leader cannot assign tasks to the manager.')
  }
  return person
}

export const addActivity = (db, taskId, userId, kind, body = '') =>
  db.query('INSERT INTO task_activity (task_id, user_id, kind, body) VALUES ($1, $2, $3, $4)', [
    taskId, userId, kind, body,
  ])
