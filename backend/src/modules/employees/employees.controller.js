import * as employeeService from './employees.service.js';
import { getCache, setCache } from '../../shared/redis.js';
import { resolveTenantId } from '../../shared/tenant.js';

export async function listEmployees(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const { department_id, job_id, status, manager_id, search, page, limit } = req.query;

    const result = await employeeService.listEmployees({
      organization_id,
      department_id,
      job_id,
      status,
      manager_id,
      search,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      meta: result.meta,
    });
  } catch (err) {
    next(err);
  }
}

export async function getEmployee(req, res, next) {
  try {
    let targetId = req.params.id;
    if (targetId === 'me') {
      if (!req.user.employee_id) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'No employee profile linked to current user' },
        });
      }
      targetId = req.user.employee_id;
    }

    if (req.user.role === 'EMPLOYEE') {
      if (!req.user.employee_id || req.user.employee_id !== targetId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Access denied: Employees can only view their own profile' },
        });
      }
    } else {
      const HR_ROLES = ['ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER'];
      if (!HR_ROLES.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Access denied' },
        });
      }
    }

    const organization_id = resolveTenantId(req);
    const employee = await employeeService.getEmployeeById(targetId, organization_id);
    return res.status(200).json({
      success: true,
      data: employee,
    });
  } catch (err) {
    next(err);
  }
}

export async function createEmployee(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const employee = await employeeService.createEmployee({
      ...req.body,
      organization_id,
    }, req.user.id);
    return res.status(201).json({
      success: true,
      data: employee,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateEmployee(req, res, next) {
  try {
    let targetId = req.params.id;
    if (targetId === 'me') {
      if (!req.user.employee_id) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'No employee profile linked to current user' },
        });
      }
      targetId = req.user.employee_id;
    }

    let updateData = { ...req.body };

    if (req.user.role === 'EMPLOYEE') {
      if (!req.user.employee_id || req.user.employee_id !== targetId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Access denied: Employees can only edit their own profile' },
        });
      }

      // Whitelist only personal & bank details for EMPLOYEE role
      const ALLOWED_EMPLOYEE_FIELDS = [
        'first_name',
        'last_name',
        'email',
        'phone',
        'date_of_birth',
        'gender',
        'address',
        'bank_account_name',
        'bank_account_number',
        'bank_ifsc',
      ];
      const filtered = {};
      for (const field of ALLOWED_EMPLOYEE_FIELDS) {
        if (updateData[field] !== undefined) {
          filtered[field] = updateData[field];
        }
      }
      updateData = filtered;
    } else {
      const HR_ROLES = ['ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'HR_MANAGER', 'HR_PAYROLL_MANAGER', 'HR_PAYROLL_USER'];
      if (!HR_ROLES.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Access denied' },
        });
      }
    }

    const organization_id = resolveTenantId(req);
    const employee = await employeeService.updateEmployee(targetId, updateData, req.user.id, organization_id);
    return res.status(200).json({
      success: true,
      data: employee,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateEmployeeStatus(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const employee = await employeeService.updateEmployeeStatus(req.params.id, req.body, req.user.id, organization_id);
    return res.status(200).json({
      success: true,
      data: employee,
    });
  } catch (err) {
    next(err);
  }
}

export async function listDepartments(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const cacheKey = `org:${organization_id}:reference:departments`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json({ success: true, data: cached, _cached: true });
    }
    const departments = await employeeService.listDepartments(organization_id);
    await setCache(cacheKey, departments, 180);
    return res.status(200).json({
      success: true,
      data: departments,
    });
  } catch (err) {
    next(err);
  }
}

export async function listJobs(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const cacheKey = `org:${organization_id}:reference:jobs`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json({ success: true, data: cached, _cached: true });
    }
    const jobs = await employeeService.listJobs(organization_id);
    await setCache(cacheKey, jobs, 180);
    return res.status(200).json({
      success: true,
      data: jobs,
    });
  } catch (err) {
    next(err);
  }
}

export async function getHierarchy(req, res, next) {
  try {
    const hierarchy = await employeeService.getEmployeeHierarchy({
      organization_id: resolveTenantId(req),
      include_terminated: req.query.include_terminated === 'true',
    });
    return res.status(200).json({
      success: true,
      data: hierarchy,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteEmployee(req, res, next) {
  try {
    const organization_id = resolveTenantId(req);
    const deleted = await employeeService.deleteEmployee(req.params.id, req.user.id, organization_id);
    return res.status(200).json({
      success: true,
      data: deleted,
      message: 'Employee deleted successfully',
    });
  } catch (err) {
    next(err);
  }
}

