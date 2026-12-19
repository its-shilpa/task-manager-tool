import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import pool, { transaction } from '../../config/db.js'
import { notFound } from '../../utils/http.js'
import { email, oneOf, text, uuid } from '../../utils/validate.js'
import { disconnectCompany } from '../live/hub.js'
import { createUser } from '../users/users.service.js'

// Super admin only (see app.js)
const router = Router()

// GET /api/companies
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.status, c.created_at AS "createdAt", s.plan_name AS plan,
            (SELECT COUNT(*) FROM users WHERE company_id = c.id AND is_active)::int AS people,
            (SELECT COUNT(*) FROM teams WHERE company_id = c.id AND NOT is_archived)::int AS teams,
            (SELECT COUNT(*) FROM tasks WHERE company_id = c.id)::int AS total,
            (SELECT COUNT(*) FROM tasks WHERE company_id = c.id AND status = 'completed')::int AS completed
       FROM companies c
       LEFT JOIN LATERAL (SELECT plan_name FROM subscriptions
                           WHERE company_id = c.id ORDER BY created_at DESC LIMIT 1) s ON TRUE
      ORDER BY c.name`
  )
  res.json({ companies: rows })
})

// POST /api/companies - company, first admin and trial in one step
router.post('/', async (req, res) => {
  const body = req.body || {}
  const name = text(body.name, 'Company name', { max: 150 })
  const adminName = text(body.adminName, 'Admin name', { max: 150 })
  const adminEmail = email(body.adminEmail)

  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)
  const slug = `${base || 'company'}-${randomBytes(3).toString('hex')}`

  const created = await transaction(async (db) => {
    const { rows } = await db.query(
      'INSERT INTO companies (name, slug) VALUES ($1, $2) RETURNING id, name, status',
      [name, slug]
    )
    await db.query(
      `INSERT INTO subscriptions (company_id, plan_name, status, start_date, end_date)
       VALUES ($1, 'Free Trial', 'trial', CURRENT_DATE, CURRENT_DATE + 14)`,
      [rows[0].id]
    )
    const admin = await createUser(db, {
      companyId: rows[0].id,
      name: adminName,
      email: adminEmail,
      role: 'company_admin',
      position: 'Administrator',
    })
    return { company: rows[0], ...admin }
  })
  res.status(201).json(created)
})

// PATCH /api/companies/:id - rename, suspend or activate
router.patch('/:id', async (req, res) => {
  const id = uuid(req.params.id, 'Company')
  const body = req.body || {}
  const name = 'name' in body ? text(body.name, 'Company name', { max: 150 }) : null
  const status = 'status' in body ? oneOf(body.status, ['active', 'suspended'], 'Status') : null

  const { rows } = await pool.query(
    `UPDATE companies SET name = COALESCE($2, name), status = COALESCE($3, status), updated_at = NOW()
      WHERE id = $1 RETURNING id, name, status`,
    [id, name, status]
  )
  if (!rows[0]) throw notFound('Company not found.')
  if (rows[0].status !== 'active') disconnectCompany(id)
  res.json({ company: rows[0] })
})

export default router
