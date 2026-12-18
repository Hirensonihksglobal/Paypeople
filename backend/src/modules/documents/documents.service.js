import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { assertHrmsFeatureEnabled, resolveDefaultOrgId } from '../organizations/hrms-settings.service.js';

export const DOCUMENT_CATEGORIES = [
  'EMPLOYMENT_CONTRACT',
  'SIGNED_CONTRACT',
  'OFFER_LETTER',
  'APPOINTMENT_LETTER',
  'IDENTITY_DOCUMENT',
  'EDUCATIONAL_CERTIFICATE',
  'EXPERIENCE_LETTER',
  'OTHER',
];

export const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const ALLOWED_DOC_EXTS = new Set(['.pdf', '.doc', '.docx', '.png', '.jpg', '.jpeg', '.webp']);
export const MAX_DOC_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'documents');

function formatDocument(doc) {
  const latestVersion = doc.versions?.[0] || null;
  return {
    id: doc.id,
    organization_id: doc.organizationId,
    employee_id: doc.employeeId,
    title: doc.title,
    category: doc.category,
    description: doc.description || '',
    is_confidential: doc.isConfidential,
    employee_visible: doc.employeeVisible,
    current_version: doc.currentVersion,
    is_archived: doc.isArchived,
    archived_at: doc.archivedAt,
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
    latest_version: latestVersion
      ? {
          id: latestVersion.id,
          version_number: latestVersion.versionNumber,
          original_name: latestVersion.originalName,
          mime_type: latestVersion.mimeType,
          file_size: latestVersion.fileSize,
          notes: latestVersion.notes,
          uploaded_by_name: latestVersion.uploadedByName,
          uploaded_at: latestVersion.uploadedAt,
        }
      : null,
    versions: (doc.versions || []).map((v) => ({
      id: v.id,
      version_number: v.versionNumber,
      original_name: v.originalName,
      mime_type: v.mimeType,
      file_size: v.fileSize,
      notes: v.notes,
      uploaded_by_name: v.uploadedByName,
      uploaded_at: v.uploadedAt,
    })),
  };
}

function validateUploadedFile(file) {
  if (!file) {
    throw new AppError(400, 'VALIDATION_ERROR', 'File is required');
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_DOC_EXTS.has(ext) && !ALLOWED_DOC_MIMES.has(file.mimetype)) {
    throw new AppError(
      400,
      'INVALID_FILE_TYPE',
      'Unsupported file format. Allowed: PDF, DOC, DOCX, PNG, JPG, WEBP.'
    );
  }
  if (file.size > MAX_DOC_SIZE_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'File size must not exceed 10 MB');
  }
  return ext || '.bin';
}

async function persistDocumentBuffer({ orgId, employeeId, file, ext }) {
  const safeDir = path.join(STORAGE_ROOT, orgId, employeeId);
  await fs.mkdir(safeDir, { recursive: true });
  const storedFileName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(safeDir, storedFileName);
  await fs.writeFile(fullPath, file.buffer);
  return { storedFileName, storagePath: path.relative(STORAGE_ROOT, fullPath) };
}

export async function listEmployeeDocuments({ employeeId, includeArchived = false, user }) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, organizationId: true },
  });
  if (!emp || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && emp.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const isEmployeeSelf = user.role === 'EMPLOYEE';
  if (isEmployeeSelf && user.employee_id !== employeeId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only access your own employment documents');
  }

  const where = {
    employeeId,
    ...(isEmployeeSelf ? { isArchived: false, isConfidential: false, employeeVisible: true } : {}),
    ...(!isEmployeeSelf && !includeArchived ? { isArchived: false } : {}),
  };

  const docs = await prisma.employeeDocument.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      versions: {
        orderBy: { versionNumber: 'desc' },
      },
    },
  });

  return docs.map(formatDocument);
}

export async function uploadNewDocument({
  employeeId,
  title,
  category,
  description,
  isConfidential = false,
  employeeVisible = true,
  notes,
  file,
  user,
}) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, organizationId: true },
  });
  if (!emp || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && emp.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Employee not found');
  }

  const orgId = await resolveDefaultOrgId(emp.organizationId || user.organization_id);
  await assertHrmsFeatureEnabled(
    orgId,
    'employeeDocumentUploadEnabled',
    'Employee Document Upload is disabled by your organisation.'
  );

  if (!DOCUMENT_CATEGORIES.includes(category)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid document category');
  }

  const ext = validateUploadedFile(file);
  const { storedFileName, storagePath } = await persistDocumentBuffer({
    orgId,
    employeeId,
    file,
    ext,
  });

  const doc = await prisma.employeeDocument.create({
    data: {
      organizationId: orgId,
      employeeId,
      title: String(title || file.originalname).trim().slice(0, 160),
      category,
      description: description || null,
      isConfidential: Boolean(isConfidential),
      employeeVisible: isConfidential ? false : Boolean(employeeVisible),
      currentVersion: 1,
      createdById: user.id,
      versions: {
        create: {
          versionNumber: 1,
          originalName: file.originalname,
          storedFileName,
          storagePath,
          mimeType: file.mimetype || 'application/octet-stream',
          fileSize: file.size,
          notes: notes || null,
          uploadedById: user.id,
          uploadedByName: user.full_name || user.email,
        },
      },
    },
    include: {
      versions: { orderBy: { versionNumber: 'desc' } },
    },
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'EMPLOYEE_DOCUMENT_UPLOADED',
    entity: 'employee_document',
    entityId: doc.id,
    payload: {
      employee_id: employeeId,
      title: doc.title,
      category: doc.category,
      version: 1,
      original_name: file.originalname,
    },
  });

  return formatDocument(doc);
}

export async function uploadDocumentVersion({ documentId, notes, file, user }) {
  const doc = await prisma.employeeDocument.findUnique({
    where: { id: documentId },
  });
  if (!doc || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && doc.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Document not found');
  }

  await assertHrmsFeatureEnabled(
    doc.organizationId,
    'employeeDocumentUploadEnabled',
    'Employee Document Upload is disabled by your organisation.'
  );

  const ext = validateUploadedFile(file);
  const { storedFileName, storagePath } = await persistDocumentBuffer({
    orgId: doc.organizationId,
    employeeId: doc.employeeId,
    file,
    ext,
  });

  const nextVersion = doc.currentVersion + 1;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.employeeDocumentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: nextVersion,
        originalName: file.originalname,
        storedFileName,
        storagePath,
        mimeType: file.mimetype || 'application/octet-stream',
        fileSize: file.size,
        notes: notes || `Version ${nextVersion}`,
        uploadedById: user.id,
        uploadedByName: user.full_name || user.email,
      },
    });

    return tx.employeeDocument.update({
      where: { id: doc.id },
      data: { currentVersion: nextVersion, isArchived: false, archivedAt: null },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
      },
    });
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'EMPLOYEE_DOCUMENT_REPLACED',
    entity: 'employee_document',
    entityId: doc.id,
    payload: { employee_id: doc.employeeId, version: nextVersion, original_name: file.originalname },
  });

  return formatDocument(updated);
}

export async function archiveEmployeeDocument({ documentId, archived = true, user }) {
  const doc = await prisma.employeeDocument.findUnique({ where: { id: documentId } });
  if (!doc || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && doc.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Document not found');
  }

  const updated = await prisma.employeeDocument.update({
    where: { id: documentId },
    data: {
      isArchived: Boolean(archived),
      archivedAt: archived ? new Date() : null,
      archivedById: archived ? user.id : null,
    },
    include: { versions: { orderBy: { versionNumber: 'desc' } } },
  });

  await writeAudit(prisma, {
    actorId: user.id,
    action: archived ? 'EMPLOYEE_DOCUMENT_ARCHIVED' : 'EMPLOYEE_DOCUMENT_RESTORED',
    entity: 'employee_document',
    entityId: doc.id,
    payload: { employee_id: doc.employeeId, title: doc.title },
  });

  return formatDocument(updated);
}

export async function getDocumentDownloadStreamData({ documentId, versionNumber, user }) {
  const doc = await prisma.employeeDocument.findUnique({
    where: { id: documentId },
    include: {
      versions: { orderBy: { versionNumber: 'desc' } },
    },
  });
  if (!doc || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && doc.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Document not found');
  }

  if (user.role === 'EMPLOYEE') {
    if (user.employee_id !== doc.employeeId || doc.isConfidential || !doc.employeeVisible || doc.isArchived) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this document');
    }
  }

  const targetVersion = versionNumber
    ? doc.versions.find((v) => v.versionNumber === Number(versionNumber))
    : doc.versions[0];

  if (!targetVersion) {
    throw new AppError(404, 'NOT_FOUND', 'Document version not found');
  }

  const resolvedPath = path.resolve(STORAGE_ROOT, targetVersion.storagePath);
  if (!resolvedPath.startsWith(STORAGE_ROOT)) {
    throw new AppError(403, 'FORBIDDEN', 'Invalid storage path');
  }

  const buffer = await fs.readFile(resolvedPath).catch(() => null);
  if (!buffer) {
    throw new AppError(404, 'FILE_MISSING', 'Document binary not found in secure storage');
  }

  return {
    buffer,
    originalName: targetVersion.originalName,
    mimeType: targetVersion.mimeType,
  };
}
