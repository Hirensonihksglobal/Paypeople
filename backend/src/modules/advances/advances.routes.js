import { Router } from 'express';
import { requireModule } from '../../middleware/module-guard.js';
import { requireRole } from '../../middleware/rbac.js';
import * as controller from './advances.controller.js';

const router = Router();

// Module gate: module must be enabled for the user's organization
router.use(requireModule('advances'));

// ── Advance List & Detail ──
router.get('/', controller.listAdvances);
router.get('/reports', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER']), controller.getReports);
router.get('/types', controller.getTypes);
router.get('/policy', controller.getPolicy);
router.get('/:id', controller.getAdvance);

// ── Advance Request Submission (All staff) ──
router.post('/', controller.createAdvance);

// ── Approval & Disbursement Actions ──
router.post('/:id/manager-action', controller.managerAction);
router.post('/:id/finance-action', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'HR_MANAGER']), controller.financeAction);
router.post('/:id/disburse', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'HR_MANAGER']), controller.disburse);
router.post('/:id/repay', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'HR_MANAGER']), controller.repay);

// ── Policy & Type Admin ──
router.post('/types', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.createType);
router.put('/types/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.updateType);

router.put('/policy', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER']), controller.updatePolicy);

export default router;
