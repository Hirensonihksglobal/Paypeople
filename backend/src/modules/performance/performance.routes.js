import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { requireModule } from '../../middleware/module-guard.js';
import { validateBody } from '../../middleware/validate.js';
import * as controller from './performance.controller.js';

const REVIEW_CYCLES = z.enum(['ANNUAL', 'HALF_YEARLY', 'QUARTERLY', 'CUSTOM']);

const createTemplateSchema = z.object({
  name: z.string().min(2).max(140),
  description: z.string().max(500).nullable().optional(),
  review_cycle: REVIEW_CYCLES.default('ANNUAL'),
  rating_scale_max: z.coerce.number().int().min(3).max(10).default(5),
  questions: z
    .array(
      z.object({
        id: z.string().optional(),
        prompt: z.string().min(2),
        type: z.enum(['TEXT', 'RATING']).default('TEXT'),
        required: z.boolean().default(false),
      })
    )
    .optional(),
});

const assignSchema = z.object({
  template_id: z.string().uuid(),
  employee_ids: z.array(z.string().uuid()).optional(),
  department_id: z.string().uuid().nullable().optional(),
  reviewer_id: z.string().uuid().nullable().optional(),
  title: z.string().max(160).optional(),
  review_cycle: REVIEW_CYCLES.optional(),
  review_period_label: z.string().min(2).max(80),
  period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const ADMIN_MANAGER_ROLES = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER', 'MANAGER'];

const router = Router();
router.use(requireAuth);
router.use(requireModule('performance'));

router.get('/templates', controller.listTemplates);
router.post('/templates', requireRole(...ADMIN_MANAGER_ROLES), validateBody(createTemplateSchema), controller.createTemplate);

router.get('/assignments', controller.listAssignments);
router.post('/assignments', requireRole(...ADMIN_MANAGER_ROLES), validateBody(assignSchema), controller.assignReviews);
router.put('/assignments/:id/self', controller.submitSelfReview);
router.put('/assignments/:id/manager', requireRole(...ADMIN_MANAGER_ROLES), controller.submitManagerReview);

export default router;
