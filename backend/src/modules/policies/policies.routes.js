import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { requireModule } from '../../middleware/module-guard.js';
import * as controller from './policies.controller.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const HR_ADMIN_ROLES = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER'];

const router = Router();
router.use(requireAuth);
router.use(requireModule('policies'));

router.get('/', controller.listPolicies);
router.get('/:id/pdf', controller.downloadPolicyPdf);
router.post('/:id/acknowledge', controller.acknowledgePolicy);

router.post('/', requireRole(...HR_ADMIN_ROLES), upload.single('file'), controller.createPolicy);
router.put('/:id', requireRole(...HR_ADMIN_ROLES), upload.single('file'), controller.updatePolicy);
router.get('/:id/acknowledgements', requireRole(...HR_ADMIN_ROLES), controller.getAcknowledgements);

export default router;
