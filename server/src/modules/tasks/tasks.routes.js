import { Router } from 'express'
import pool, { transaction } from '../../config/db.js'
import { badRequest, forbidden, HttpError } from '../../utils/http.js'
import { date, oneOf, text, uuid } from '../../utils/validate.js'
import { publish } from '../live/hub.js'
import { pushNotification, saveNotification } from '../notifications/notify.js'
import { loadTeam, teamMemberIds } from '../teams/teams.service.js'
import {
  addActivity, checkAssignee, isFinished, loadTask, NEXT_STATUS, PRIORITIES, STATUSES,
  TASK_COLUMNS, TASK_FROM, TASK_VISIBLE, taskParams,
} from './tasks.service.js'

const router = Router()
const PAGE_SIZE = 30

const STATUS_TEXT = {
  accepted: 'accepted', active: 'started', completed: 'completed', failed: 'could not finish',
}

// Tell every open browser that may show this task to reload it.
async function taskChanged(req, teamId, userIds) {
  const members = teamId ? await teamMemberIds(pool, teamId) : []
  publish({ type: 'task' }, { userIds: [...members, ...userIds], companyId: req.companyId })
  pushNotification(userIds)
}

function dueDate(value) {
  const clean = date(value, 'Due date')
  // One day of slack, because "today" differs between time zones.
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10)
  if (clean < yesterday) throw badRequest('The due date cannot be in the past.')
  return clean
}

// GET /api/tasks?view=mine&status=active&teamId=...&assigneeId=...&search=...&page=1
router.get('/', async (req, res) => {
  const { view, status, teamId, assigneeId, search } = req.query
  const params = taskParams(req)
  const where = [TASK_VISIBLE]
  const filter = (sql, value) => {
    params.push(value)
    where.push(sql.replaceAll('?', `$${params.length}`))
  }

  if (view === 'mine') where.push('k.assigned_to = $2')
  if (teamId) filter('k.team_id = ?', uuid(teamId, 'Team'))
  if (assigneeId) filter('k.assigned_to = ?', uuid(assigneeId, 'Person'))
  if (search) {
    const term = text(search, 'Search', { max: 100, required: false }).replace(/[\\%_]/g, '\\$&')
    filter('(k.title ILIKE ? OR a.name ILIKE ?)', `%${term}%`)
  }

  // The tab counters ignore the status filter, so they are counted first.
  const countSql = `SELECT k.status, COUNT(*)::int AS count ${TASK_FROM}
                     WHERE ${where.join(' AND ')} GROUP BY k.status`
  const countParams = [...params]

  if (status === 'overdue') {
    where.push(`k.status IN ('new', 'accepted', 'active') AND k.due_date < CURRENT_DATE`)
  } else if (status) {
    filter('k.status = ?', oneOf(status, STATUSES, 'Status'))
  }
  const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 10_000)
  params.push(PAGE_SIZE + 1, (page - 1) * PAGE_SIZE)

  const [counted, listed] = await Promise.all([
    pool.query(countSql, countParams),
    pool.query(
      `SELECT ${TASK_COLUMNS} ${TASK_FROM} WHERE ${where.join(' AND ')}
        ORDER BY k.status IN ('completed', 'failed'), k.due_date NULLS LAST, k.created_at DESC, k.id
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    ),
  ])

  const counts = Object.fromEntries(STATUSES.map((name) => [name, 0]))
  for (const row of counted.rows) counts[row.status] = row.count
  counts.total = Object.values(counts).reduce((sum, n) => sum + n, 0)

  res.json({
    tasks: listed.rows.slice(0, PAGE_SIZE),
    hasMore: listed.rows.length > PAGE_SIZE,
    counts,
  })
})

// POST /api/tasks
// Admin: anyone in the company, with or without a team.
// Manager / team lead: people inside a team they lead.
router.post('/', async (req, res) => {
  const body = req.body || {}
  const team = body.teamId ? await loadTeam(req, body.teamId, { writable: true }) : null
  if (team ? !team.canLead : !req.isAdmin) {
    throw forbidden('You can only create tasks in a team you lead.')
  }

  const title = text(body.title, 'Title', { max: 200 })
  const description = text(body.description, 'Description', { max: 5000, required: false })
  const category = text(body.category, 'Category', { max: 100, required: false })
  const priority = oneOf(body.priority ?? 'medium', PRIORITIES, 'Priority')
  const due = dueDate(body.dueDate)
  const person = await checkAssignee(req, body.assignedTo, team)

  const id = await transaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO tasks (company_id, team_id, title, description, category, priority, due_date,
                          assigned_to, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [req.companyId, team?.id ?? null, title, description, category, priority, due, person.id, req.user.id]
    )
    const taskId = rows[0].id
    await addActivity(db, taskId, req.user.id, 'created', `assigned to ${person.name}`)

    // Announce the task in the team chat, where people can reply to it.
    if (team) {
      await db.query(
        `INSERT INTO messages (company_id, sender_id, team_id, body, task_id) VALUES ($1, $2, $3, $4, $5)`,
        [req.companyId, req.user.id, team.id, `New task for ${person.name}`, taskId]
      )
    }
    if (person.id !== req.user.id) {
      await saveNotification(db, req.companyId, [person.id],
        `${req.user.name} assigned you: ${title}`, `/tasks/${taskId}`)
    }
    return taskId
  })

  await taskChanged(req, team?.id, [person.id])
  if (team) {
    publish({ type: 'message' }, { userIds: await teamMemberIds(pool, team.id), companyId: req.companyId })
  }
  res.status(201).json({ id })
})

// GET /api/tasks/:id - task with its comments and history
router.get('/:id', async (req, res) => {
  const task = await loadTask(req, req.params.id)
  const { rows } = await pool.query(
    `SELECT x.id, x.kind, x.body, x.created_at AS "createdAt", u.name AS "userName"
       FROM task_activity x JOIN users u ON u.id = x.user_id
      WHERE x.task_id = $1 ORDER BY x.id`,
    [task.id]
  )
  res.json({ task, activity: rows })
})

// PATCH /api/tasks/:id - edit or reassign (people who lead the team)
router.patch('/:id', async (req, res) => {
  const task = await loadTask(req, req.params.id)
  if (!task.canManage) throw forbidden()
  if (isFinished(task.status)) throw badRequest('Reopen the task before changing it.')

  const body = req.body || {}
  const next = {
    title: 'title' in body ? text(body.title, 'Title', { max: 200 }) : task.title,
    description: 'description' in body
      ? text(body.description, 'Description', { max: 5000, required: false })
      : task.description,
    category: 'category' in body
      ? text(body.category, 'Category', { max: 100, required: false })
      : task.category,
    priority: 'priority' in body ? oneOf(body.priority, PRIORITIES, 'Priority') : task.priority,
    dueDate: 'dueDate' in body && body.dueDate !== task.dueDate ? dueDate(body.dueDate) : task.dueDate,
  }
  const edited = Object.keys(next).filter((key) => next[key] !== task[key])

  let person = null
  if ('assignedTo' in body && body.assignedTo !== task.assigneeId) {
    const team = task.teamId ? await loadTeam(req, task.teamId, { writable: true }) : null
    person = await checkAssignee(req, body.assignedTo, team)
  }

  await transaction(async (db) => {
    // The status check stops an edit from overwriting a change made meanwhile.
    const { rowCount } = await db.query(
      `UPDATE tasks
          SET title = $3, description = $4, category = $5, priority = $6, due_date = $7,
              assigned_to = COALESCE($8::uuid, assigned_to),
              status = CASE WHEN $8::uuid IS NULL THEN status ELSE 'new' END, updated_at = NOW()
        WHERE id = $1 AND status = $2`,
      [task.id, task.status, next.title, next.description, next.category, next.priority,
        next.dueDate, person?.id ?? null]
    )
    if (!rowCount) throw new HttpError(409, 'The task has just changed. Please reload it.')

    if (edited.length) {
      const names = edited.map((key) => (key === 'dueDate' ? 'due date' : key))
      await addActivity(db, task.id, req.user.id, 'edited', names.join(', '))
    }
    if (person) {
      await addActivity(db, task.id, req.user.id, 'assigned', person.name)
      if (person.id !== req.user.id) {
        await saveNotification(db, req.companyId, [person.id],
          `${req.user.name} assigned you: ${next.title}`, `/tasks/${task.id}`)
      }
    } else if (edited.length && task.assigneeId !== req.user.id) {
      await saveNotification(db, req.companyId, [task.assigneeId],
        `${req.user.name} updated: ${next.title}`, `/tasks/${task.id}`)
    }
  })

  await taskChanged(req, task.teamId, [task.assigneeId, person?.id])
  res.json({ success: true })
})

// POST /api/tasks/:id/status { status, note }
router.post('/:id/status', async (req, res) => {
  const task = await loadTask(req, req.params.id)
  const status = oneOf(req.body?.status, STATUSES, 'Status')
  const note = text(req.body?.note, 'Reason', { max: 1000, required: status === 'failed' })

  const reopening = isFinished(task.status) && status === 'active'
  if (reopening) {
    if (!task.canManage) throw forbidden('Only a manager or team leader can reopen a task.')
  } else {
    if (task.assigneeId !== req.user.id) throw forbidden('Only the assigned person can do this.')
    if (!NEXT_STATUS[task.status].includes(status)) {
      throw badRequest('This status change is not possible.')
    }
  }

  const other = reopening ? task.assigneeId : task.creatorId
  await transaction(async (db) => {
    const { rowCount } = await db.query(
      `UPDATE tasks
          SET status = $3::varchar, updated_at = NOW(),
              completed_at = CASE WHEN $3::varchar = 'completed' THEN NOW() END
        WHERE id = $1 AND status = $2`,
      [task.id, task.status, status]
    )
    if (!rowCount) throw new HttpError(409, 'The task has just changed. Please reload it.')

    await addActivity(db, task.id, req.user.id, 'status', reopening ? 'reopened' : status)
    if (note) await addActivity(db, task.id, req.user.id, 'comment', note)
    if (other !== req.user.id) {
      await saveNotification(db, req.companyId, [other],
        `${req.user.name} ${reopening ? 'reopened' : STATUS_TEXT[status]}: ${task.title}`,
        `/tasks/${task.id}`)
    }
  })

  await taskChanged(req, task.teamId, [task.assigneeId, task.creatorId])
  res.json({ success: true })
})

// POST /api/tasks/:id/comments
router.post('/:id/comments', async (req, res) => {
  const task = await loadTask(req, req.params.id)
  const body = text(req.body?.body, 'Comment', { max: 2000 })
  const others = [task.assigneeId, task.creatorId].filter((id) => id !== req.user.id)

  await transaction(async (db) => {
    await addActivity(db, task.id, req.user.id, 'comment', body)
    await saveNotification(db, req.companyId, others,
      `${req.user.name} commented on: ${task.title}`, `/tasks/${task.id}`)
  })
  await taskChanged(req, task.teamId, [task.assigneeId, task.creatorId])
  res.status(201).json({ success: true })
})

// DELETE /api/tasks/:id - leads only while nobody has accepted it, admins always
router.delete('/:id', async (req, res) => {
  const task = await loadTask(req, req.params.id)
  if (!task.canManage) throw forbidden()

  const { rowCount } = await pool.query(
    `DELETE FROM tasks WHERE id = $1 AND ($2 OR status = 'new')`,
    [task.id, req.isAdmin]
  )
  if (!rowCount) throw badRequest('Only tasks that nobody has accepted yet can be deleted.')
  await taskChanged(req, task.teamId, [task.assigneeId])
  res.json({ success: true })
})

export default router
