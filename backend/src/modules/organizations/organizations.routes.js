import { Router } from 'express';
import * as orgController from './organizations.controller.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';

const router = Router();

const ADMIN_ROLES = ['SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'ADMIN'];
const INVITE_ROLES = ['SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'HR_MANAGER', 'ADMIN'];
const SYSTEM_ADMIN_ONLY = ['SYSTEM_ADMIN', 'ADMIN'];

// Module registry is readable by any authenticated user (needed for navigation & feature awareness)
router.get('/registry', requireAuth, orgController.getRegistry);

// Current organization endpoints (Organization Admin & staff)
router.get('/current', requireAuth, orgController.get);
router.put('/current', requireAuth, requireRole(...ADMIN_ROLES), orgController.update);

// Settings & Preferences
router.get('/current/hrms-settings', requireAuth, orgController.getHrmsSettings);
router.put('/current/hrms-settings', requireAuth, requireRole(...ADMIN_ROLES), orgController.updateHrmsSettings);
router.get('/current/settings/:category', requireAuth, orgController.getSettings);
router.post('/current/settings/:category', requireAuth, requireRole(...ADMIN_ROLES), orgController.saveSettings);

// Custom Employee Fields
router.get('/current/custom-fields', requireAuth, orgController.listCustomFields);
router.post('/current/custom-fields', requireAuth, requireRole(...ADMIN_ROLES), orgController.saveCustomField);
router.delete('/current/custom-fields/:fieldId', requireAuth, requireRole(...ADMIN_ROLES), orgController.deleteCustomField);

// Module configuration for current org
router.get('/current/modules', requireAuth, orgController.getModules);
router.put('/current/modules/:moduleId', requireAuth, requireRole(...ADMIN_ROLES), orgController.updateModule);

// Staff Invitations for current org
router.get('/current/invitations', requireAuth, requireRole(...INVITE_ROLES), orgController.listInvitations);
router.post('/current/invitations', requireAuth, requireRole(...INVITE_ROLES), orgController.createInvitation);
router.delete('/current/invitations/:inviteId', requireAuth, requireRole(...INVITE_ROLES), orgController.revokeInvitation);

// Organization Management (Platform System Admin)
router.get('/', requireAuth, requireRole(...SYSTEM_ADMIN_ONLY), orgController.list);
router.post('/', requireAuth, requireRole(...SYSTEM_ADMIN_ONLY), orgController.create);
router.get('/:id', requireAuth, requireRole(...ADMIN_ROLES), orgController.get);
router.put('/:id', requireAuth, requireRole(...ADMIN_ROLES), orgController.update);
router.get('/:id/modules', requireAuth, requireRole(...ADMIN_ROLES), orgController.getModules);
router.put('/:id/modules/:moduleId', requireAuth, requireRole(...ADMIN_ROLES), orgController.updateModule);

export default router;
