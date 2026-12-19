import {
  findUserById,
  renewSessionIfNeeded,
  verifyAccessToken,
} from '../modules/auth/auth.service.js'
import pool from '../config/db.js'
import { badRequest, forbidden, HttpError, notFound } from '../utils/http.js'
import { uuid } from '../utils/validate.js'

// Who is calling? Reads the login cookie and loads the CURRENT user from the
// database, so a changed role or a blocked account works immediately.
export async function authenticate(req, res, next) {
  const token = req.cookies?.taskflow_access_token
  if (!token) throw new HttpError(401, 'Authentication required.')

  let decoded
  try {
    decoded = verifyAccessToken(token)
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.')
  }

  const user = await findUserById(decoded.sub)

  if (!user || !user.can_log_in || user.token_version !== decoded.ver) {
    throw new HttpError(401, 'Your session is no longer valid.')
  }

  renewSessionIfNeeded(res, user, decoded)

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.company_id,
    companyName: user.company_name,
    position: user.position,
    mustChangePassword: user.must_change_password,
    leadRole: user.lead_role,
  }

  next()
}

// People with a temporary password can only change it, nothing else.
export function requirePasswordChanged(req, res, next) {
  if (req.user.mustChangePassword) throw forbidden('Change your temporary password first.')
  next()
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden()
  next()
}

// Which company does this request work on?
//   normal users  -> always their own company, whatever the browser sends
//   super admin   -> the company opened in the app (X-Company-Id header)
// Every query after this filters on req.companyId.
export async function companyScope(req, res, next) {
  if (req.user.role === 'super_admin') {
    const chosen = req.get('X-Company-Id')
    if (!chosen) throw badRequest('Open a company first.')

    const { rowCount } = await pool.query('SELECT 1 FROM companies WHERE id = $1', [
      uuid(chosen, 'Company'),
    ])
    if (!rowCount) throw notFound('Company not found.')
    req.companyId = chosen.toLowerCase()
  } else {
    req.companyId = req.user.companyId
  }

  // Full access inside req.companyId
  req.isAdmin = ['super_admin', 'company_admin'].includes(req.user.role)
  next()
}

export function requireAdmin(req, res, next) {
  if (!req.isAdmin) throw forbidden()
  next()
}
