
import { Router } from 'express';
import rateLimit from 'express-rate-limit';

import {
  login,
  logout,
  getCurrentUser,
} from './auth.controller.js';

import { authenticate } from '../../middleware/auth.middleware.js';

const router = Router();

// Limit repeated login attempts.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.',
  },
});

// Public route.
router.post('/login', loginLimiter, login);

// Protected route.
router.post('/logout', authenticate, logout);

// Protected route.
router.get('/me', authenticate, getCurrentUser);

export default router;
