import { createTemporaryPassword, hashPassword } from '../auth/auth.service.js'

// Create an account with a temporary password. The password is returned once,
// to be shown to the admin. Only its hash is stored.

export async function createUser(db, { companyId, name, email, role, position }) {
  const temporaryPassword = createTemporaryPassword()
  const { rows } = await db.query(
    `INSERT INTO users (company_id, name, email, password_hash, role, position, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE)
     RETURNING id, name, email, role, position`,
    [companyId, name, email, await hashPassword(temporaryPassword), role, position]
  )
  return { user: rows[0], temporaryPassword }
}
