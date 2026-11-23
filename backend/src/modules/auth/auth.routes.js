import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as auth from './auth.controller.js';

import { env } from '../../config/env.js';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 5 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.body?.email || 'anonymous'}:${req.ip}`,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many login attempts', details: [] },
  },
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long'),
});

const updateProfileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
});

const themeSchema = z.object({
  themeColor: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Must be a valid HEX color code (e.g. #7C3AED)').nullable().optional(),
});

const router = Router();

router.post('/login', loginLimiter, validateBody(loginSchema), auth.login);
router.post('/logout', auth.logout);
router.get('/me', auth.me);
router.patch('/profile', requireAuth, validateBody(updateProfileSchema), auth.updateProfile);
router.post('/change-password', requireAuth, validateBody(changePasswordSchema), auth.changePassword);
router.patch('/theme', requireAuth, validateBody(themeSchema), auth.updateTheme);

export default router;
