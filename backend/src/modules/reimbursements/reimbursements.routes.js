import { Router } from 'express';
import { requireModule } from '../../middleware/module-guard.js';
import { requireRole } from '../../middleware/rbac.js';
import * as controller from './reimbursements.controller.js';

const router = Router();

// Module gate: module must be enabled for the user's organization
router.use(requireModule('reimbursements'));

// ── Claims List & Detail ──
router.get('/', controller.listClaims);
router.get('/reports', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER']), controller.getReports);
router.get('/categories', controller.getCategories);
router.get('/policy', controller.getPolicy);
router.get('/:id', controller.getClaim);

// ── Claim Submission (All staff) ──
router.post('/', controller.createClaim);

// ── Approval Actions ──
router.post('/:id/manager-action', controller.managerAction);
router.post('/:id/finance-action', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'HR_MANAGER']), controller.financeAction);

// ── Policy & Category Admin ──
router.post('/categories', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.createCategory);
router.put('/categories/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.updateCategory);
router.delete('/categories/:id', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER']), controller.deleteCategory);

router.put('/policy', requireRole(['ADMIN', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER']), controller.updatePolicy);

export default router;
