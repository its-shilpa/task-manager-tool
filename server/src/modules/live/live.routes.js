import { Router } from 'express'
import { uuid } from '../../utils/validate.js'
import { addConnection } from './hub.js'

const router = Router()

// GET /api/live
router.get('/', (req, res) => {
  const { id, role, companyId } = req.user

  let adminOf = null
  if (role === 'company_admin') adminOf = companyId
  // EventSource cannot send headers, so the super admin's company is in the URL.
  if (role === 'super_admin' && req.query.companyId) adminOf = uuid(req.query.companyId, 'Company')

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  })
  res.write('retry: 3000\n\n')

  const remove = addConnection({ userId: id, companyId, adminOf, res })
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000)
  // Reconnect now and then, so the login is checked again.
  const recheck = setTimeout(() => res.end(), 10 * 60_000)

  res.on('close', () => {
    clearInterval(heartbeat)
    clearTimeout(recheck)
    remove()
  })
})

export default router
