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

const registerOrgSchema = z.object({
  organizationName: z.string().min(2, 'Organisation name must be at least 2 characters').max(120),
  organizationCode: z.string().max(16).optional(),
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().email('Please enter a valid work email'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

const resetPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  code: z.string().min(6, 'Verification code is required').max(12),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long'),
});

const switchOrgSchema = z.object({
  organizationId: z.string().uuid('Valid organization ID is required'),
});

const acceptInviteSchema = z.object({
  token: z.string().min(10, 'Invalid invitation token'),
  fullName: z.string().min(2).max(120).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
});

const router = Router();

router.post('/register-organization', loginLimiter, validateBody(registerOrgSchema), auth.registerOrganization);
router.post('/forgot-password', loginLimiter, validateBody(forgotPasswordSchema), auth.forgotPassword);
router.post('/reset-password', loginLimiter, validateBody(resetPasswordSchema), auth.resetPassword);
router.get('/invitations/:token', auth.previewInvitation);
router.post('/accept-invitation', loginLimiter, validateBody(acceptInviteSchema), auth.acceptInvitation);
router.post('/accept-invite', loginLimiter, validateBody(acceptInviteSchema), auth.acceptInvitation);
router.post('/switch-organization', requireAuth, validateBody(switchOrgSchema), auth.switchOrganization);
router.post('/login', loginLimiter, validateBody(loginSchema), auth.login);
router.post('/logout', auth.logout);
router.get('/me', auth.me);
router.patch('/profile', requireAuth, validateBody(updateProfileSchema), auth.updateProfile);
router.post('/change-password', requireAuth, validateBody(changePasswordSchema), auth.changePassword);
router.patch('/theme', requireAuth, validateBody(themeSchema), auth.updateTheme);

export default router;
