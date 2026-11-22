import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import * as timeoff from './timeoff.controller.js';
import {
  createTypeSchema,
  listAllocationsQuerySchema,
  createAllocationSchema,
  listRequestsQuerySchema,
  createRequestSchema,
  refuseRequestSchema,
  statusChangeSchema,
} from './timeoff.schemas.js';

const router = Router();

router.use(requireAuth);

const HR_ROLES = ['ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER', 'SYSTEM_ADMIN', 'ORG_ADMIN'];

// Manager pending approvals & conflict check
router.get('/manager/pending', timeoff.getPendingApprovals);
router.get('/approvals', timeoff.getPendingApprovals);

// Reports & Leave Balance Report
router.get('/reports/balance-report', timeoff.getLeaveBalanceReport);
router.get('/balance-report', timeoff.getLeaveBalanceReport);

// Employee Leave Ledger
router.get('/ledger/:employeeId', timeoff.getEmployeeLeaveLedger);
router.post('/ledger/adjust', requireRole(...HR_ROLES), timeoff.adjustLeaveBalance);

// Leave Accrual Policies
router.get('/policies', timeoff.listLeavePolicies);
router.get('/policies/:id', timeoff.getLeavePolicy);
router.post('/policies', requireRole(...HR_ROLES), timeoff.createLeavePolicy);
router.put('/policies/:id', requireRole(...HR_ROLES), timeoff.updateLeavePolicy);
router.delete('/policies/:id', requireRole(...HR_ROLES), timeoff.deleteLeavePolicy);
router.post('/policies/preview', timeoff.previewAccrualCalculation);
router.post('/policies/run-accrual', requireRole(...HR_ROLES), timeoff.runLeaveAccrualScheduler);

// Types
router.get('/types', timeoff.listTypes);
router.post(
  '/types',
  requireRole(...HR_ROLES),
  validateBody(createTypeSchema),
  timeoff.createType
);

// Allocations
router.get('/allocations', validateQuery(listAllocationsQuerySchema), timeoff.listAllocations);
router.post(
  '/allocations',
  requireRole(...HR_ROLES),
  validateBody(createAllocationSchema),
  timeoff.createAllocation
);

// Requests
router.get('/requests', validateQuery(listRequestsQuerySchema), timeoff.listRequests);
router.post('/requests', validateBody(createRequestSchema), timeoff.createRequest);

// Contract route: POST /requests/:id/status-changes { action: APPROVE | REFUSE }
router.post(
  '/requests/:id/status-changes',
  validateBody(statusChangeSchema),
  timeoff.statusChange
);

// Cancellation
router.delete('/requests/:id', timeoff.cancelRequest);
router.put('/requests/:id/cancel', timeoff.cancelRequest);
router.post('/requests/:id/cancel', timeoff.cancelRequest);

// Manager / HR Approvals
router.patch('/requests/:id/approve', timeoff.approveRequest);
router.put('/requests/:id/approve', timeoff.approveRequest);

router.patch('/requests/:id/refuse', timeoff.refuseRequest);
router.put('/requests/:id/refuse', timeoff.refuseRequest);

export default router;
