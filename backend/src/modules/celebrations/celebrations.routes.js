import { Router } from 'express';
import { requireModule } from '../../middleware/module-guard.js';
import { requireRole } from '../../middleware/rbac.js';
import * as controller from './celebrations.controller.js';

const router = Router();

// Module gate: module must be enabled for the user's organization
router.use(requireModule('celebrations'));

// ── Upcoming celebrations (accessible to all authenticated roles) ──
router.get('/upcoming', controller.getUpcoming);

// ── Event Types & Settings (HR & Admin) ──
router.get('/settings', controller.getSettings);
router.put('/settings/:eventTypeCode', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.updateSetting);

router.get('/types', controller.getTypes);
router.post('/types', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.createType);
router.put('/types/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.updateType);
router.delete('/types/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.deleteType);

// ── Employee Events CRUD ──
router.get('/events', controller.listEvents);
router.post('/events', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'EMPLOYEE']), controller.createEvent);
router.put('/events/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'EMPLOYEE']), controller.updateEvent);
router.delete('/events/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.deleteEvent);

// ── Engine Execution (Daily scheduled job or manual trigger) ──
router.post('/run-engine', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.runEngine);

export default router;
