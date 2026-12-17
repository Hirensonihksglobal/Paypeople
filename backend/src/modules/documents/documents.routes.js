import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { requireModule } from '../../middleware/module-guard.js';
import * as controller from './documents.controller.js';
import { MAX_DOC_SIZE_BYTES } from './documents.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOC_SIZE_BYTES },
});

const HR_ADMIN_ROLES = ['SYSTEM_ADMIN', 'ORG_ADMIN', 'ADMIN', 'HR_MANAGER'];

const router = Router();
router.use(requireAuth);
router.use(requireModule('documents'));

router.get('/', controller.listDocuments);
router.get('/:id/download', controller.downloadDocument);
router.post('/', requireRole(...HR_ADMIN_ROLES), upload.single('file'), controller.uploadDocument);
router.post('/:id/versions', requireRole(...HR_ADMIN_ROLES), upload.single('file'), controller.uploadVersion);
router.patch('/:id/archive', requireRole(...HR_ADMIN_ROLES), controller.archiveDocument);

export default router;
