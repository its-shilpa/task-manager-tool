import { Router } from 'express'
import rateLimit, { ipKeyGenerator } from 'express-rate-limit'
import { authenticate } from '../../middleware/auth.middleware.js'
import { changePassword, getCurrentUser, login, logout } from './auth.controller.js'

const router = Router()

// Only FAILED attempts count.
const limiter = (limit, keyGenerator) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    keyGenerator,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many attempts. Please try again in 15 minutes.' },
  })

// 10 wrong passwords per account, and 100 per address for guessing many accounts.
// A whole office often shares one address, so the second limit is higher.
const perAddress = limiter(100, (req) => ipKeyGenerator(req.ip))
const perAccount = limiter(
  10,
  (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email).trim().toLowerCase().slice(0, 255)}`
)
const perUser = limiter(10, (req) => req.user.id)

router.post('/login', perAddress, perAccount, login)
router.post('/logout', logout)
router.get('/me', authenticate, getCurrentUser)
router.post('/change-password', authenticate, perUser, changePassword)

export default router
