import { Router } from 'express'
import pool from '../../config/db.js'
import { companyScope, requireRole } from '../../middleware/auth.middleware.js'
import { TASK_COLUMNS, TASK_FROM, TASK_VISIBLE, taskParams } from '../tasks/tasks.service.js'

const router = Router()

// Admins: the whole company. Leads: their teams and own tasks. Employees: own tasks.
const MY_AREA = `($3 OR k.assigned_to = $2 OR me.role IN ('manager', 'team_lead'))`

const COUNTS = `
  COUNT(k.id)::int AS total,
  COUNT(k.id) FILTER (WHERE k.status = 'new')::int AS new,
  COUNT(k.id) FILTER (WHERE k.status = 'accepted')::int AS accepted,
  COUNT(k.id) FILTER (WHERE k.status = 'active')::int AS active,
  COUNT(k.id) FILTER (WHERE k.status = 'completed')::int AS completed,
  COUNT(k.id) FILTER (WHERE k.status = 'failed')::int AS failed,
  COUNT(k.id) FILTER (WHERE k.status IN ('new', 'accepted', 'active')
                        AND k.due_date < CURRENT_DATE)::int AS overdue`

// GET /api/dashboard/platform - super admin, all companies together
router.get('/platform', requireRole('super_admin'), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${COUNTS},
            (SELECT COUNT(*) FROM companies WHERE status = 'active')::int AS companies,
            (SELECT COUNT(*) FROM users WHERE is_active AND company_id IS NOT NULL)::int AS people
       FROM tasks k`
  )
  res.json({ counts: rows[0] })
})

// GET /api/dashboard - one company, from the point of view of the caller
//   mine     -> my own tasks
//   company  -> admins only: everything in the company
//   teams    -> progress of the teams I lead (admins: all teams)
//   upcoming -> open work by due date, for the area the caller looks after
//   trend    -> tasks completed per day in the last 14 days, same area
router.get('/', companyScope, async (req, res) => {
  const { companyId, isAdmin, user } = req

  const [mine, company, teams, upcoming, trend] = await Promise.all([
    pool.query(`SELECT ${COUNTS} FROM tasks k WHERE k.company_id = $1 AND k.assigned_to = $2`, [
      companyId, user.id,
    ]),
    isAdmin
      ? pool.query(
          `SELECT ${COUNTS},
                  (SELECT COUNT(*) FROM users WHERE company_id = $1 AND is_active)::int AS people,
                  (SELECT COUNT(*) FROM teams WHERE company_id = $1 AND NOT is_archived)::int AS teams
             FROM tasks k WHERE k.company_id = $1`,
          [companyId]
        )
      : null,
    pool.query(
      `SELECT t.id, t.name, t.kind, ${COUNTS}
         FROM teams t
         LEFT JOIN tasks k ON k.team_id = t.id
        WHERE t.company_id = $1 AND NOT t.is_archived
          AND ($3 OR EXISTS (SELECT 1 FROM team_members m
                              WHERE m.team_id = t.id AND m.user_id = $2
                                AND m.role IN ('manager', 'team_lead')))
        GROUP BY t.id ORDER BY overdue DESC, t.name`,
      [companyId, user.id, isAdmin]
    ),
    pool.query(
      `SELECT ${TASK_COLUMNS} ${TASK_FROM}
        WHERE ${TASK_VISIBLE} AND k.status IN ('new', 'accepted', 'active')
          AND ${MY_AREA}
        ORDER BY k.due_date NULLS LAST, k.created_at DESC LIMIT 8`,
      taskParams(req)
    ),
    pool.query(
      `SELECT d.day::date AS day, COALESCE(n.count, 0)::int AS count
         FROM generate_series(CURRENT_DATE - 13, CURRENT_DATE, INTERVAL '1 day') AS d(day)
         LEFT JOIN (
           SELECT k.completed_at::date AS day, COUNT(*) AS count ${TASK_FROM}
            WHERE ${TASK_VISIBLE} AND ${MY_AREA}
              AND k.status = 'completed' AND k.completed_at >= CURRENT_DATE - 13
            GROUP BY 1) n ON n.day = d.day::date
        ORDER BY d.day`,
      taskParams(req)
    ),
  ])

  res.json({
    mine: mine.rows[0],
    company: company?.rows[0] ?? null,
    teams: teams.rows,
    upcoming: upcoming.rows,
    trend: trend.rows,
  })
})

export default router
