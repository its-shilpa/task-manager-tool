import { Router } from 'express'
import pool from '../../config/db.js'
import { badRequest, forbidden, notFound } from '../../utils/http.js'
import { messageId, text, uuid } from '../../utils/validate.js'
import { publish } from '../live/hub.js'
import { loadTeam, teamMemberIds } from '../teams/teams.service.js'

const router = Router()
const PAGE_SIZE = 50

// Both directions of a private chat between $1 and $2
const DIRECT = `x.recipient_id IS NOT NULL
  AND LEAST(x.sender_id, x.recipient_id) = LEAST($1::uuid, $2::uuid)
  AND GREATEST(x.sender_id, x.recipient_id) = GREATEST($1::uuid, $2::uuid)`
// $2 is not needed for a team, but both kinds share the same parameters
const TEAM = 'x.team_id = $1::uuid AND $2::uuid IS NOT NULL'

// GET /api/chat - the list on the left side of the chat page
router.get('/', async (req, res) => {
  const me = req.user.id
  const [teams, people] = await Promise.all([
    pool.query(
      `SELECT t.id, t.name, t.kind, last.body AS "lastBody", last.created_at AS "lastAt",
              (SELECT COUNT(*) FROM messages x
                WHERE m.user_id IS NOT NULL AND x.team_id = t.id
                  AND x.sender_id <> $2 AND x.created_at > m.last_read_at)::int AS unread
         FROM teams t
         LEFT JOIN team_members m ON m.team_id = t.id AND m.user_id = $2
         LEFT JOIN LATERAL (SELECT body, created_at FROM messages
                             WHERE team_id = t.id ORDER BY id DESC LIMIT 1) last ON TRUE
        WHERE t.company_id = $1 AND NOT t.is_archived AND ($3 OR m.user_id IS NOT NULL)
        ORDER BY last.created_at DESC NULLS LAST, t.name`,
      [req.companyId, me, req.isAdmin]
    ),
    pool.query(
      `SELECT * FROM (
         SELECT DISTINCT ON (u.id) u.id, u.name, u.position, x.body AS "lastBody",
                x.created_at AS "lastAt",
                (SELECT COUNT(*) FROM messages n
                  WHERE n.sender_id = u.id AND n.recipient_id = $2 AND n.read_at IS NULL)::int AS unread
           FROM messages x
           JOIN users u ON u.id = CASE WHEN x.sender_id = $2 THEN x.recipient_id ELSE x.sender_id END
          WHERE x.company_id = $1 AND x.recipient_id IS NOT NULL
            AND (x.sender_id = $2 OR x.recipient_id = $2)
          ORDER BY u.id, x.id DESC) chats
        ORDER BY "lastAt" DESC`,
      [req.companyId, me]
    ),
  ])
  res.json({ teams: teams.rows, people: people.rows })
})

// $1, $2 identify the conversation, $3 is "older than this message"
async function listMessages(where, params, before) {
  const { rows } = await pool.query(
    `SELECT x.id, x.body, x.created_at AS "createdAt", x.sender_id AS "senderId", u.name AS "senderName",
            k.id AS "taskId", k.title AS "taskTitle", k.status AS "taskStatus",
            r.id AS "replyId", r.body AS "replyBody", ru.name AS "replyName"
       FROM messages x
       JOIN users u ON u.id = x.sender_id
       LEFT JOIN tasks k ON k.id = x.task_id
       LEFT JOIN messages r ON r.id = x.reply_to_id
       LEFT JOIN users ru ON ru.id = r.sender_id
      WHERE ${where} AND ($3::bigint IS NULL OR x.id < $3::bigint)
      ORDER BY x.id DESC LIMIT ${PAGE_SIZE + 1}`,
    [...params, before ? messageId(before, 'Message') : null]
  )
  return { messages: rows.slice(0, PAGE_SIZE).reverse(), hasMore: rows.length > PAGE_SIZE }
}

// A reply must point to a message of the same conversation.
async function readMessage(req, where, params) {
  const body = text(req.body?.body, 'Message', { max: 4000 })
  if (!req.body.replyToId) return { body, replyTo: null }

  const replyTo = messageId(req.body.replyToId, 'Reply')
  const { rowCount } = await pool.query(
    `SELECT 1 FROM messages x WHERE ${where} AND x.id = $3`,
    [...params, replyTo]
  )
  if (!rowCount) throw badRequest('The message you reply to was not found.')
  return { body, replyTo }
}

// --- Team chat ----------------------------------------------------------------
router.get('/teams/:id', async (req, res) => {
  const team = await loadTeam(req, req.params.id)
  const result = await listMessages(TEAM, [team.id, req.user.id], req.query.before)
  res.json({ title: team.name, subtitle: team.kind, readOnly: team.isArchived, ...result })
})

router.post('/teams/:id', async (req, res) => {
  const team = await loadTeam(req, req.params.id, { writable: true })
  const { body, replyTo } = await readMessage(req, TEAM, [team.id, req.user.id])
  await pool.query(
    `INSERT INTO messages (company_id, sender_id, team_id, body, reply_to_id) VALUES ($1, $2, $3, $4, $5)`,
    [req.companyId, req.user.id, team.id, body, replyTo]
  )
  publish({ type: 'message' }, {
    userIds: [req.user.id, ...(await teamMemberIds(pool, team.id))],
    companyId: req.companyId,
  })
  res.status(201).json({ success: true })
})

router.post('/teams/:id/read', async (req, res) => {
  await pool.query('UPDATE team_members SET last_read_at = NOW() WHERE team_id = $1 AND user_id = $2', [
    uuid(req.params.id, 'Team'), req.user.id,
  ])
  res.json({ success: true })
})

// --- Private chat -------------------------------------------------------------
// Private means private: admins cannot read other people's chats. The super
// admin belongs to no company and has no private chats.
async function loadPerson(req) {
  if (req.user.role === 'super_admin') throw forbidden('Private chat is for people of the company.')
  const id = uuid(req.params.id, 'Person')
  if (id === req.user.id) throw badRequest('You cannot chat with yourself.')

  const { rows } = await pool.query(
    'SELECT id, name, position, is_active FROM users WHERE id = $1 AND company_id = $2',
    [id, req.companyId]
  )
  if (!rows[0]) throw notFound('Person not found.')
  return rows[0]
}

router.get('/people/:id', async (req, res) => {
  const person = await loadPerson(req)
  const result = await listMessages(DIRECT, [req.user.id, person.id], req.query.before)
  res.json({ title: person.name, subtitle: person.position, readOnly: !person.is_active, ...result })
})

router.post('/people/:id', async (req, res) => {
  const person = await loadPerson(req)
  if (!person.is_active) throw badRequest('This account is blocked.')
  const { body, replyTo } = await readMessage(req, DIRECT, [req.user.id, person.id])
  await pool.query(
    `INSERT INTO messages (company_id, sender_id, recipient_id, body, reply_to_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [req.companyId, req.user.id, person.id, body, replyTo]
  )
  publish({ type: 'message' }, { userIds: [req.user.id, person.id] })
  res.status(201).json({ success: true })
})

router.post('/people/:id/read', async (req, res) => {
  await pool.query(
    `UPDATE messages SET read_at = NOW()
      WHERE recipient_id = $1 AND sender_id = $2 AND read_at IS NULL`,
    [req.user.id, uuid(req.params.id, 'Person')]
  )
  res.json({ success: true })
})

export default router
