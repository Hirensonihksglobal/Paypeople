import * as docService from './documents.service.js';
import { AppError } from '../../shared/errors.js';

export async function listDocuments(req, res, next) {
  try {
    const employeeId = req.query.employee_id || req.user?.employee_id;
    if (!employeeId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'employee_id is required');
    }
    const docs = await docService.listEmployeeDocuments({
      employeeId,
      includeArchived: req.query.include_archived === 'true',
      user: req.user,
    });
    return res.status(200).json({ success: true, data: docs });
  } catch (err) {
    next(err);
  }
}

export async function uploadDocument(req, res, next) {
  try {
    const { employee_id, title, category, description, is_confidential, employee_visible, notes } = req.body;
    if (!employee_id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'employee_id is required');
    }
    const doc = await docService.uploadNewDocument({
      employeeId: employee_id,
      title,
      category: category || 'OTHER',
      description,
      isConfidential: is_confidential === true || is_confidential === 'true',
      employeeVisible: employee_visible === undefined ? true : (employee_visible === true || employee_visible === 'true'),
      notes,
      file: req.file,
      user: req.user,
    });
    return res.status(201).json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
}

export async function uploadVersion(req, res, next) {
  try {
    const doc = await docService.uploadDocumentVersion({
      documentId: req.params.id,
      notes: req.body?.notes,
      file: req.file,
      user: req.user,
    });
    return res.status(201).json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
}

export async function archiveDocument(req, res, next) {
  try {
    const archived = req.body?.archived !== undefined ? Boolean(req.body.archived) : true;
    const doc = await docService.archiveEmployeeDocument({
      documentId: req.params.id,
      archived,
      user: req.user,
    });
    return res.status(200).json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
}

export async function downloadDocument(req, res, next) {
  try {
    const { buffer, originalName, mimeType } = await docService.getDocumentDownloadStreamData({
      documentId: req.params.id,
      versionNumber: req.query.version,
      user: req.user,
    });
    const safeFilename = String(originalName || 'document').replace(/["\r\n]/g, '_');
    const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buffer.length);
    return res.end(buffer);
  } catch (err) {
    next(err);
  }
}
