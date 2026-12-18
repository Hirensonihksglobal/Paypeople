import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { resolveDefaultOrgId } from '../organizations/hrms-settings.service.js';

function formatReference(ref) {
  return {
    id: ref.id,
    organization_id: ref.organizationId,
    employee_id: ref.employeeId,
    reference_name: ref.referenceName,
    reference_employee_code: ref.referenceEmployeeCode || '',
    relationship: ref.relationship,
    designation: ref.designation || '',
    company_name: ref.companyName || '',
    contact_number: ref.contactNumber || '',
    email: ref.email || '',
    reference_type: ref.referenceType,
    remarks: ref.remarks || '',
    added_at: ref.addedAt,
    added_by_name: ref.addedByName || '—',
    updated_by_name: ref.updatedByName || null,
    is_archived: ref.isArchived,
    archived_at: ref.archivedAt,
    created_at: ref.createdAt,
    updated_at: ref.updatedAt,
  };
}

export async function listEmployeeReferences({ employeeId, includeArchived = false, user }) {
  const emp = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, organizationId: true } });
  if (!emp || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && emp.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const refs = await prisma.employeeReference.findMany({
    where: {
      employeeId,
      ...(includeArchived ? {} : { isArchived: false }),
    },
    orderBy: [{ isArchived: 'asc' }, { addedAt: 'desc' }],
  });

  return refs.map(formatReference);
}

export async function createEmployeeReference(data, user) {
  const emp = await prisma.employee.findUnique({
    where: { id: data.employee_id },
    select: { id: true, organizationId: true },
  });
  if (!emp || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && emp.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const orgId = await resolveDefaultOrgId(emp.organizationId || user.organization_id);

  const created = await prisma.employeeReference.create({
    data: {
      organizationId: orgId,
      employeeId: data.employee_id,
      referenceName: data.reference_name.trim(),
      referenceEmployeeCode: data.reference_employee_code?.trim() || null,
      relationship: data.relationship.trim(),
      designation: data.designation?.trim() || null,
      companyName: data.company_name?.trim() || null,
      contactNumber: data.contact_number?.trim() || null,
      email: data.email?.trim() || null,
      referenceType: data.reference_type || 'INTERNAL',
      remarks: data.remarks?.trim() || null,
      addedById: user.id,
      addedByName: user.full_name || user.email,
    },
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'EMPLOYEE_REFERENCE_ADDED',
    entity: 'employee_reference',
    entityId: created.id,
    payload: {
      employee_id: data.employee_id,
      reference_name: created.referenceName,
      reference_type: created.referenceType,
    },
  });

  return formatReference(created);
}

export async function updateEmployeeReference(id, data, user) {
  const existing = await prisma.employeeReference.findUnique({ where: { id } });
  if (!existing || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && existing.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Reference record not found');
  }

  const updateData = {
    updatedById: user.id,
    updatedByName: user.full_name || user.email,
  };
  if (data.reference_name !== undefined) updateData.referenceName = data.reference_name.trim();
  if (data.reference_employee_code !== undefined) updateData.referenceEmployeeCode = data.reference_employee_code?.trim() || null;
  if (data.relationship !== undefined) updateData.relationship = data.relationship.trim();
  if (data.designation !== undefined) updateData.designation = data.designation?.trim() || null;
  if (data.company_name !== undefined) updateData.companyName = data.company_name?.trim() || null;
  if (data.contact_number !== undefined) updateData.contactNumber = data.contact_number?.trim() || null;
  if (data.email !== undefined) updateData.email = data.email?.trim() || null;
  if (data.reference_type !== undefined) updateData.referenceType = data.reference_type;
  if (data.remarks !== undefined) updateData.remarks = data.remarks?.trim() || null;

  const updated = await prisma.employeeReference.update({
    where: { id },
    data: updateData,
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'EMPLOYEE_REFERENCE_UPDATED',
    entity: 'employee_reference',
    entityId: id,
    payload: { employee_id: existing.employeeId, reference_name: updated.referenceName },
  });

  return formatReference(updated);
}

export async function archiveEmployeeReference(id, archived = true, user) {
  const existing = await prisma.employeeReference.findUnique({ where: { id } });
  if (!existing || (user?.organization_id && user.role !== 'SYSTEM_ADMIN' && existing.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Reference record not found');
  }

  const updated = await prisma.employeeReference.update({
    where: { id },
    data: {
      isArchived: Boolean(archived),
      archivedAt: archived ? new Date() : null,
      archivedById: archived ? user.id : null,
      updatedById: user.id,
      updatedByName: user.full_name || user.email,
    },
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: archived ? 'EMPLOYEE_REFERENCE_ARCHIVED' : 'EMPLOYEE_REFERENCE_RESTORED',
    entity: 'employee_reference',
    entityId: id,
    payload: { employee_id: existing.employeeId, reference_name: existing.referenceName },
  });

  return formatReference(updated);
}
