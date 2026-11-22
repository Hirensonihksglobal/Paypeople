import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './notifications.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', controller.getNotifications);
router.put('/read-all', controller.markAllRead);
router.put('/:id/read', controller.markRead);

export default router;
