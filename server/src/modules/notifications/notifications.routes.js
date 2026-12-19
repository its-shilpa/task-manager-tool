import { Router } from 'express'
import pool from '../../config/db.js'

const router = Router()

// GET /api/notifications - bell list plus the two counters in the app header
router.get('/', async (req, res) => {
  const me = req.user.id
  const [items, counts] = await Promise.all([
    pool.query(
      `SELECT id, text, link, read_at IS NULL AS unread, created_at AS "createdAt"
         FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 30`,
      [me]
    ),
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND read_at IS NULL)::int AS unread,
         ((SELECT COUNT(*) FROM messages WHERE recipient_id = $1 AND read_at IS NULL) +
          (SELECT COUNT(*) FROM messages x
             JOIN team_members m ON m.team_id = x.team_id AND m.user_id = $1
             JOIN teams t ON t.id = x.team_id AND NOT t.is_archived
            WHERE x.sender_id <> $1 AND x.created_at > m.last_read_at))::int AS "unreadMessages"`,
      [me]
    ),
  ])
  res.json({ items: items.rows, ...counts.rows[0] })
})

// POST /api/notifications/read
router.post('/read', async (req, res) => {
  await pool.query(
    'UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL',
    [req.user.id]
  )
  res.json({ success: true })
})

export default router
