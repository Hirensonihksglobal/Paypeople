import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { assertHrmsFeatureEnabled, resolveDefaultOrgId } from '../organizations/hrms-settings.service.js';

export const POLICY_CATEGORIES = [
  'HR_POLICY',
  'LEAVE_POLICY',
  'ATTENDANCE_POLICY',
  'WFH_POLICY',
  'CODE_OF_CONDUCT',
  'BEHAVIOUR_POLICY',
  'IT_SECURITY',
  'SALARY_PAYROLL',
  'REIMBURSEMENT',
  'TRAVEL',
  'DISCIPLINARY',
  'OTHER',
];

const POLICY_STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'policies');

function formatPolicy(policy, employeeId = null) {
  const latestVersion = policy.versions?.[0] || null;
  const userAck = employeeId
    ? (policy.acknowledgements || []).find(
        (a) => a.employeeId === employeeId && latestVersion && a.versionId === latestVersion.id
      )
    : null;

  return {
    id: policy.id,
    organization_id: policy.organizationId,
    title: policy.title,
    category: policy.category,
    summary: policy.summary || '',
    status: policy.status,
    current_version: policy.currentVersion,
    requires_acknowledgement: policy.requiresAcknowledgement,
    effective_date: policy.effectiveDate,
    acknowledged_by_me: Boolean(userAck),
    my_acknowledged_at: userAck?.acknowledgedAt || null,
    acknowledgement_count: policy._count?.acknowledgements ?? (policy.acknowledgements?.length || 0),
    latest_version: latestVersion
      ? {
          id: latestVersion.id,
          version_number: latestVersion.versionNumber,
          content: latestVersion.content || '',
          has_pdf: Boolean(latestVersion.pdfStoragePath),
          pdf_original_name: latestVersion.pdfOriginalName || null,
          pdf_size: latestVersion.pdfSize || null,
          effective_date: latestVersion.effectiveDate,
          change_notes: latestVersion.changeNotes || '',
          published_at: latestVersion.publishedAt,
          created_by_name: latestVersion.createdByName || null,
          created_at: latestVersion.createdAt,
        }
      : null,
    versions: (policy.versions || []).map((v) => ({
      id: v.id,
      version_number: v.versionNumber,
      content: v.content || '',
      has_pdf: Boolean(v.pdfStoragePath),
      pdf_original_name: v.pdfOriginalName || null,
      pdf_size: v.pdfSize || null,
      effective_date: v.effectiveDate,
      change_notes: v.changeNotes || '',
      published_at: v.publishedAt,
      created_by_name: v.createdByName || null,
      created_at: v.createdAt,
    })),
    created_at: policy.createdAt,
    updated_at: policy.updatedAt,
  };
}

async function persistPolicyPdf(orgId, file) {
  if (!file) return null;
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext !== '.pdf' && file.mimetype !== 'application/pdf') {
    throw new AppError(400, 'INVALID_FILE_TYPE', 'Policy attachments must be PDF files');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'Policy PDF must not exceed 15 MB');
  }
  const dir = path.join(POLICY_STORAGE_ROOT, orgId);
  await fs.mkdir(dir, { recursive: true });
  const storedName = `${Date.now()}-${crypto.randomUUID()}.pdf`;
  const fullPath = path.join(dir, storedName);
  await fs.writeFile(fullPath, file.buffer);
  return {
    pdfOriginalName: file.originalname,
    pdfStoredName: storedName,
    pdfStoragePath: path.relative(POLICY_STORAGE_ROOT, fullPath),
    pdfMimeType: 'application/pdf',
    pdfSize: file.size,
  };
}

export async function listPolicies({ orgId, category, search, status, user }) {
  const resolvedOrg = await resolveDefaultOrgId(orgId || user.organization_id);
  await assertHrmsFeatureEnabled(resolvedOrg, 'companyPoliciesEnabled', 'Company Policies module is disabled.');

  const isEmployee = user.role === 'EMPLOYEE';
  const where = {
    organizationId: resolvedOrg,
    ...(isEmployee ? { status: 'PUBLISHED' } : {}),
    ...(!isEmployee && status && status !== 'ALL' ? { status } : {}),
  };

  if (category && category !== 'ALL') {
    where.category = category;
  }
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { summary: { contains: q, mode: 'insensitive' } },
    ];
  }

  const policies = await prisma.companyPolicy.findMany({
    where,
    orderBy: [{ updatedAt: 'desc' }],
    include: {
      versions: { orderBy: { versionNumber: 'desc' } },
      acknowledgements: user.employee_id
        ? { where: { employeeId: user.employee_id } }
        : false,
      _count: { select: { acknowledgements: true } },
    },
  });

  return policies.map((p) => formatPolicy(p, user.employee_id));
}

export async function createPolicy({ orgId, data, file, user }) {
  const resolvedOrg = await resolveDefaultOrgId(orgId || user.organization_id);
  await assertHrmsFeatureEnabled(resolvedOrg, 'companyPoliciesEnabled', 'Company Policies module is disabled.');

  if (!POLICY_CATEGORIES.includes(data.category)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid policy category');
  }

  const pdfMeta = await persistPolicyPdf(resolvedOrg, file);
  const status =
    data.status === 'PUBLISHED' || data.publish === true || data.publish === 'true'
      ? 'PUBLISHED'
      : 'DRAFT';
  const effectiveDate = data.effective_date ? new Date(data.effective_date) : new Date();

  const created = await prisma.companyPolicy.create({
    data: {
      organizationId: resolvedOrg,
      title: data.title.trim(),
      category: data.category,
      summary: data.summary || null,
      status,
      currentVersion: 1,
      requiresAcknowledgement: data.requires_acknowledgement === true || data.requires_acknowledgement === 'true',
      effectiveDate,
      createdById: user.id,
      updatedById: user.id,
      versions: {
        create: {
          versionNumber: 1,
          content: data.content || '',
          ...(pdfMeta || {}),
          effectiveDate,
          changeNotes: data.change_notes || 'Initial version',
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
          createdById: user.id,
          createdByName: user.full_name || user.email,
        },
      },
    },
    include: {
      versions: { orderBy: { versionNumber: 'desc' } },
      _count: { select: { acknowledgements: true } },
    },
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'COMPANY_POLICY_CREATED',
    entity: 'company_policy',
    entityId: created.id,
    payload: { title: created.title, category: created.category, status },
  });

  return formatPolicy(created);
}

export async function updatePolicyVersion({ policyId, data, file, user }) {
  const existing = await prisma.companyPolicy.findUnique({
    where: { id: policyId },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!existing || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && existing.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Company policy not found');
  }

  const latest = existing.versions[0];
  const pdfMeta = await persistPolicyPdf(existing.organizationId, file);
  const createNewVersion =
    data.create_new_version === true ||
    data.create_new_version === 'true' ||
    Boolean(pdfMeta) ||
    (data.content !== undefined && data.content !== latest?.content);

  const effectiveDate = data.effective_date ? new Date(data.effective_date) : existing.effectiveDate;
  const nextStatus = data.status || (data.publish ? 'PUBLISHED' : existing.status);

  const updated = await prisma.$transaction(async (tx) => {
    let nextVersionNum = existing.currentVersion;
    if (createNewVersion) {
      nextVersionNum = existing.currentVersion + 1;
      await tx.companyPolicyVersion.create({
        data: {
          policyId,
          versionNumber: nextVersionNum,
          content: data.content !== undefined ? data.content : latest?.content || '',
          pdfOriginalName: pdfMeta?.pdfOriginalName ?? latest?.pdfOriginalName ?? null,
          pdfStoredName: pdfMeta?.pdfStoredName ?? latest?.pdfStoredName ?? null,
          pdfStoragePath: pdfMeta?.pdfStoragePath ?? latest?.pdfStoragePath ?? null,
          pdfMimeType: pdfMeta?.pdfMimeType ?? latest?.pdfMimeType ?? null,
          pdfSize: pdfMeta?.pdfSize ?? latest?.pdfSize ?? null,
          effectiveDate,
          changeNotes: data.change_notes || `Updated to version ${nextVersionNum}`,
          publishedAt: nextStatus === 'PUBLISHED' ? new Date() : null,
          createdById: user.id,
          createdByName: user.full_name || user.email,
        },
      });
    } else if (nextStatus === 'PUBLISHED' && latest && !latest.publishedAt) {
      await tx.companyPolicyVersion.update({
        where: { id: latest.id },
        data: { publishedAt: new Date() },
      });
    }

    return tx.companyPolicy.update({
      where: { id: policyId },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.summary !== undefined ? { summary: data.summary } : {}),
        ...(data.requires_acknowledgement !== undefined
          ? { requiresAcknowledgement: data.requires_acknowledgement === true || data.requires_acknowledgement === 'true' }
          : {}),
        status: nextStatus,
        effectiveDate,
        currentVersion: nextVersionNum,
        updatedById: user.id,
      },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        _count: { select: { acknowledgements: true } },
      },
    });
  }, { maxWait: 10000, timeout: 30000 });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'COMPANY_POLICY_UPDATED',
    entity: 'company_policy',
    entityId: policyId,
    payload: { status: nextStatus, version: updated.currentVersion },
  });

  return formatPolicy(updated);
}

export async function acknowledgePolicy({ policyId, user, ipAddress }) {
  if (!user.employee_id) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Employee profile required to acknowledge policies');
  }

  const policy = await prisma.companyPolicy.findUnique({
    where: { id: policyId },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!policy || policy.status !== 'PUBLISHED' || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && policy.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Published policy not found');
  }

  const latestVersion = policy.versions[0];
  if (!latestVersion) {
    throw new AppError(404, 'NOT_FOUND', 'Policy version not found');
  }

  const ack = await prisma.policyAcknowledgement.upsert({
    where: {
      policyId_versionId_employeeId: {
        policyId,
        versionId: latestVersion.id,
        employeeId: user.employee_id,
      },
    },
    update: {},
    create: {
      organizationId: policy.organizationId,
      policyId,
      versionId: latestVersion.id,
      versionNumber: latestVersion.versionNumber,
      employeeId: user.employee_id,
      ipAddress: ipAddress || null,
    },
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'COMPANY_POLICY_ACKNOWLEDGED',
    entity: 'company_policy',
    entityId: policyId,
    payload: {
      employee_id: user.employee_id,
      version_number: latestVersion.versionNumber,
    },
  });

  return ack;
}

export async function getPolicyAcknowledgements(policyId, user = null) {
  const policy = await prisma.companyPolicy.findUnique({
    where: { id: policyId },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!policy || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && policy.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Company policy not found');
  }

  const latestVersion = policy.versions[0];
  const [employees, acks] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId: policy.organizationId, status: { not: 'TERMINATED' } },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        department: { select: { name: true } },
      },
      orderBy: { employeeCode: 'asc' },
    }),
    prisma.policyAcknowledgement.findMany({
      where: { policyId },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      },
      orderBy: { acknowledgedAt: 'desc' },
    }),
  ]);

  const currentAckEmpIds = new Set(
    acks.filter((a) => latestVersion && a.versionId === latestVersion.id).map((a) => a.employeeId)
  );

  const pendingEmployees = employees
    .filter((e) => !currentAckEmpIds.has(e.id))
    .map((e) => ({
      id: e.id,
      employee_code: e.employeeCode,
      full_name: `${e.firstName} ${e.lastName}`.trim(),
      department: e.department?.name || 'General',
    }));

  return {
    policy_id: policy.id,
    title: policy.title,
    current_version: policy.currentVersion,
    acknowledged_count: currentAckEmpIds.size,
    pending_count: pendingEmployees.length,
    acknowledgements: acks.map((a) => ({
      id: a.id,
      employee_id: a.employeeId,
      employee_code: a.employee?.employeeCode,
      employee_name: a.employee ? `${a.employee.firstName} ${a.employee.lastName}`.trim() : 'Employee',
      version_number: a.versionNumber,
      acknowledged_at: a.acknowledgedAt,
    })),
    pending_employees: pendingEmployees,
  };
}

export async function getPolicyPdfStreamData({ policyId, versionNumber, user }) {
  const policy = await prisma.companyPolicy.findUnique({
    where: { id: policyId },
    include: { versions: { orderBy: { versionNumber: 'desc' } } },
  });
  if (!policy || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && policy.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Policy not found');
  }
  if (user.role === 'EMPLOYEE' && policy.status !== 'PUBLISHED') {
    throw new AppError(403, 'FORBIDDEN', 'Only published policies can be accessed');
  }

  const version = versionNumber
    ? policy.versions.find((v) => v.versionNumber === Number(versionNumber))
    : policy.versions[0];

  if (!version || !version.pdfStoragePath) {
    throw new AppError(404, 'NOT_FOUND', 'No PDF attachment available for this policy version');
  }

  const resolved = path.resolve(POLICY_STORAGE_ROOT, version.pdfStoragePath);
  if (!resolved.startsWith(POLICY_STORAGE_ROOT)) {
    throw new AppError(403, 'FORBIDDEN', 'Invalid storage path');
  }
  const buffer = await fs.readFile(resolved).catch(() => null);
  if (!buffer) {
    throw new AppError(404, 'FILE_MISSING', 'Policy PDF file not found');
  }

  return {
    buffer,
    originalName: version.pdfOriginalName || `${policy.title}.pdf`,
  };
}
