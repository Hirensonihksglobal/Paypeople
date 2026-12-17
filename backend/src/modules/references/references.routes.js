import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { validateBody } from '../../middleware/validate.js';
import * as controller from './references.controller.js';

const REFERENCE_TYPES = z.enum(['INTERNAL', 'PREVIOUS_EMPLOYER', 'ACADEMIC', 'PERSONAL', 'OTHER']);

const createReferenceSchema = z.object({
  employee_id: z.string().uuid(),
  reference_name: z.string().min(1).max(140),
  reference_employee_code: z.string().max(30).nullable().optional(),
  relationship: z.string().min(1).max(80),
  designation: z.string().max(120).nullable().optional(),
  company_name: z.string().max(140).nullable().optional(),
  contact_number: z.string().max(30).nullable().optional(),
  email: z.string().email().max(255).nullable().optional().or(z.literal('')),
  reference_type: REFERENCE_TYPES.default('INTERNAL'),
  remarks: z.string().max(1000).nullable().optional(),
});

const updateReferenceSchema = createReferenceSchema.omit({ employee_id: true }).partial();

const HR_ADMIN_ONLY = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER'];

const router = Router();
router.use(requireAuth);
router.use(requireRole(...HR_ADMIN_ONLY));

router.get('/', controller.listReferences);
router.post('/', validateBody(createReferenceSchema), controller.createReference);
router.patch('/:id', validateBody(updateReferenceSchema), controller.updateReference);
router.patch('/:id/archive', controller.archiveReference);

export default router;
