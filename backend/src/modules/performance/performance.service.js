import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { assertHrmsFeatureEnabled, resolveDefaultOrgId } from '../organizations/hrms-settings.service.js';

export const DEFAULT_REVIEW_QUESTIONS = [
  { id: 'q1', prompt: 'What were your key achievements during this review period?', type: 'TEXT', required: true },
  { id: 'q2', prompt: 'What are your major strengths?', type: 'TEXT', required: true },
  { id: 'q3', prompt: 'What challenges did you face?', type: 'TEXT', required: false },
  { id: 'q4', prompt: 'How would you rate your overall performance?', type: 'RATING', required: true },
  { id: 'q5', prompt: 'What skills would you like to improve?', type: 'TEXT', required: false },
  { id: 'q6', prompt: 'What are your goals for the next review period?', type: 'TEXT', required: true },
  { id: 'q7', prompt: 'Do you require any additional training or support?', type: 'TEXT', required: false },
];

async function ensureDefaultTemplate(orgId, actorId = null) {
  const count = await prisma.performanceTemplate.count({
    where: { organizationId: orgId, isActive: true },
  });
  if (count > 0) return;

  await prisma.performanceTemplate.create({
    data: {
      organizationId: orgId,
      name: 'Standard Self & Manager Performance Review',
      description: 'Default comprehensive appraisal form covering achievements, strengths, challenges, rating, and development goals.',
      reviewCycle: 'ANNUAL',
      ratingScaleMax: 5,
      questions: DEFAULT_REVIEW_QUESTIONS,
      isActive: true,
      createdById: actorId,
    },
  });
}

function formatAssignment(a) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const dueStr = a.dueDate ? new Date(a.dueDate).toISOString().slice(0, 10) : null;
  const isOverdue =
    Boolean(dueStr) && dueStr < todayStr && ['PENDING', 'IN_PROGRESS'].includes(a.status);

  return {
    id: a.id,
    organization_id: a.organizationId,
    template_id: a.templateId,
    template_name: a.template?.name || 'Performance Review',
    rating_scale_max: a.template?.ratingScaleMax || 5,
    employee_id: a.employeeId,
    employee: a.employee
      ? {
          id: a.employee.id,
          employee_code: a.employee.employeeCode,
          full_name: `${a.employee.firstName} ${a.employee.lastName}`.trim(),
          department: a.employee.department?.name || 'General',
          designation: a.employee.job?.name || 'Staff Member',
          manager_id: a.employee.managerId || null,
        }
      : null,
    reviewer_id: a.reviewerId,
    title: a.title,
    review_cycle: a.reviewCycle,
    review_period_label: a.reviewPeriodLabel,
    period_start: a.periodStart,
    period_end: a.periodEnd,
    due_date: a.dueDate,
    status: a.status,
    is_overdue: isOverdue,
    self_rating: a.selfRating !== null && a.selfRating !== undefined ? Number(a.selfRating) : null,
    self_achievements: a.selfAchievements || '',
    self_challenges: a.selfChallenges || '',
    training_requirements: a.trainingRequirements || '',
    self_submitted_at: a.selfSubmittedAt,
    manager_rating: a.managerRating !== null && a.managerRating !== undefined ? Number(a.managerRating) : null,
    manager_comments: a.managerComments || '',
    manager_reviewed_at: a.managerReviewedAt,
    finalized_at: a.finalizedAt,
    is_archived: a.isArchived,
    responses: (a.responses || []).map((r) => ({
      id: r.id,
      question_id: r.questionId,
      question_text: r.questionText,
      question_type: r.questionType,
      answer_text: r.answerText || '',
      self_rating: r.selfRating,
      manager_comment: r.managerComment || '',
      manager_rating: r.managerRating,
    })),
    created_at: a.createdAt,
    updated_at: a.updatedAt,
  };
}

export async function listTemplates(orgId, actorId) {
  const resolvedOrg = await resolveDefaultOrgId(orgId);
  await assertHrmsFeatureEnabled(resolvedOrg, 'performanceReviewEnabled', 'Performance Review module is disabled.');
  await ensureDefaultTemplate(resolvedOrg, actorId);

  return prisma.performanceTemplate.findMany({
    where: { organizationId: resolvedOrg, isActive: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createTemplate(orgId, data, actorId) {
  const resolvedOrg = await resolveDefaultOrgId(orgId);
  await assertHrmsFeatureEnabled(resolvedOrg, 'performanceReviewEnabled', 'Performance Review module is disabled.');

  const questions =
    Array.isArray(data.questions) && data.questions.length > 0
      ? data.questions.map((q, idx) => ({
          id: q.id || `q_${idx + 1}`,
          prompt: String(q.prompt || '').trim(),
          type: q.type === 'RATING' ? 'RATING' : 'TEXT',
          required: Boolean(q.required),
        }))
      : DEFAULT_REVIEW_QUESTIONS;

  const template = await prisma.performanceTemplate.create({
    data: {
      organizationId: resolvedOrg,
      name: data.name.trim(),
      description: data.description || null,
      reviewCycle: data.review_cycle || 'ANNUAL',
      ratingScaleMax: Number(data.rating_scale_max || 5),
      questions,
      createdById: actorId,
    },
  });

  await writeAudit(prisma, {
    actorId,
    action: 'PERFORMANCE_TEMPLATE_CREATED',
    entity: 'performance_template',
    entityId: template.id,
    payload: { name: template.name, review_cycle: template.reviewCycle },
  });

  return template;
}

export async function assignReviews(orgId, data, user) {
  const resolvedOrg = await resolveDefaultOrgId(orgId);
  await assertHrmsFeatureEnabled(resolvedOrg, 'performanceReviewEnabled', 'Performance Review module is disabled.');

  const template = await prisma.performanceTemplate.findUnique({
    where: { id: data.template_id },
  });
  if (!template || (template.organizationId && template.organizationId !== resolvedOrg)) {
    throw new AppError(404, 'NOT_FOUND', 'Performance review template not found');
  }

  let targetEmployeeIds = Array.isArray(data.employee_ids) ? [...new Set(data.employee_ids)] : [];
  if (data.department_id) {
    const deptEmployees = await prisma.employee.findMany({
      where: {
        organizationId: resolvedOrg,
        departmentId: data.department_id,
        status: { not: 'TERMINATED' },
      },
      select: { id: true },
    });
    targetEmployeeIds = [...new Set([...targetEmployeeIds, ...deptEmployees.map((e) => e.id)])];
  }

  if (targetEmployeeIds.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'No target employees selected for review assignment');
  }

  // Manager scoping: MANAGER can only assign to direct reports; all employees must belong to resolvedOrg
  const employees = await prisma.employee.findMany({
    where: { id: { in: targetEmployeeIds }, organizationId: resolvedOrg },
    select: { id: true, managerId: true, firstName: true, lastName: true },
  });

  if (user.role === 'MANAGER') {
    const unauthorized = employees.filter((e) => e.managerId !== user.employee_id);
    if (unauthorized.length > 0) {
      throw new AppError(403, 'FORBIDDEN', 'Managers can only assign performance reviews to their direct reports');
    }
  }

  const questions = Array.isArray(template.questions) ? template.questions : DEFAULT_REVIEW_QUESTIONS;
  const created = await prisma.$transaction(async (tx) => {
    const rows = [];
    for (const emp of employees) {
      const assignment = await tx.performanceReviewAssignment.create({
        data: {
          organizationId: resolvedOrg,
          templateId: template.id,
          employeeId: emp.id,
          reviewerId: data.reviewer_id || emp.managerId || null,
          title: data.title?.trim() || `${template.name} — ${data.review_period_label}`,
          reviewCycle: data.review_cycle || template.reviewCycle,
          reviewPeriodLabel: data.review_period_label.trim(),
          periodStart: new Date(data.period_start),
          periodEnd: new Date(data.period_end),
          dueDate: new Date(data.due_date),
          status: 'PENDING',
          responses: {
            create: questions.map((q, idx) => ({
              questionId: q.id || `q_${idx + 1}`,
              questionText: q.prompt,
              questionType: q.type || 'TEXT',
            })),
          },
        },
        include: {
          template: { select: { name: true, ratingScaleMax: true } },
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              managerId: true,
              department: { select: { name: true } },
              job: { select: { name: true } },
            },
          },
          responses: { orderBy: { createdAt: 'asc' } },
        },
      });
      rows.push(assignment);
    }
    return rows;
  }, { maxWait: 10000, timeout: 30000 });

  await writeAudit(prisma, {
    actorId: user.id,
    action: 'PERFORMANCE_REVIEWS_ASSIGNED',
    entity: 'performance_review',
    entityId: template.id,
    payload: {
      count: created.length,
      review_period_label: data.review_period_label,
      department_id: data.department_id || null,
    },
  });

  return created.map(formatAssignment);
}

export async function listAssignments({ orgId, employeeId, status, includeArchived = false, user }) {
  const resolvedOrg = await resolveDefaultOrgId(orgId || user.organization_id);
  await assertHrmsFeatureEnabled(resolvedOrg, 'performanceReviewEnabled', 'Performance Review module is disabled.');

  const where = {
    organizationId: resolvedOrg,
    ...(includeArchived ? {} : { isArchived: false }),
  };

  if (user.role === 'EMPLOYEE') {
    where.employeeId = user.employee_id || '00000000-0000-0000-0000-000000000000';
  } else if (user.role === 'MANAGER') {
    if (employeeId) {
      where.employeeId = employeeId;
    } else {
      where.OR = [
        { employeeId: user.employee_id || '00000000-0000-0000-0000-000000000000' },
        { reviewerId: user.employee_id },
        { employee: { managerId: user.employee_id } },
      ];
    }
  } else if (employeeId) {
    where.employeeId = employeeId;
  }

  if (status && status !== 'ALL' && status !== 'OVERDUE') {
    where.status = status;
  }

  const list = await prisma.performanceReviewAssignment.findMany({
    where,
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    include: {
      template: { select: { name: true, ratingScaleMax: true } },
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          managerId: true,
          department: { select: { name: true } },
          job: { select: { name: true } },
        },
      },
      responses: { orderBy: { createdAt: 'asc' } },
    },
  });

  const formatted = list.map(formatAssignment);
  if (status === 'OVERDUE') {
    return formatted.filter((item) => item.is_overdue);
  }
  return formatted;
}

export async function submitSelfReview(assignmentId, data, user) {
  const assignment = await prisma.performanceReviewAssignment.findUnique({
    where: { id: assignmentId },
    include: { responses: true },
  });
  if (!assignment || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && assignment.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Performance review assignment not found');
  }
  if (assignment.employeeId !== user.employee_id && !['ADMIN', 'SYSTEM_ADMIN', 'ORG_OWNER', 'ORG_ADMIN', 'HR_MANAGER'].includes(user.role)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only fill your own assigned performance review');
  }
  if (['FINALIZED', 'ARCHIVED'].includes(assignment.status)) {
    throw new AppError(409, 'STATE_ERROR', 'This performance review is finalized and cannot be edited');
  }

  const isSubmit = Boolean(data.submit);
  const nextStatus = isSubmit ? 'SUBMITTED' : 'IN_PROGRESS';

  const updated = await prisma.$transaction(async (tx) => {
    if (Array.isArray(data.responses)) {
      for (const r of data.responses) {
        await tx.performanceReviewResponse.updateMany({
          where: { assignmentId, questionId: r.question_id },
          data: {
            answerText: r.answer_text ?? undefined,
            selfRating: r.self_rating !== undefined && r.self_rating !== null ? Number(r.self_rating) : undefined,
          },
        });
      }
    }

    return tx.performanceReviewAssignment.update({
      where: { id: assignmentId },
      data: {
        status: nextStatus,
        selfRating: data.self_rating !== undefined && data.self_rating !== null ? Number(data.self_rating) : undefined,
        selfAchievements: data.self_achievements !== undefined ? data.self_achievements : undefined,
        selfChallenges: data.self_challenges !== undefined ? data.self_challenges : undefined,
        trainingRequirements: data.training_requirements !== undefined ? data.training_requirements : undefined,
        ...(isSubmit ? { selfSubmittedAt: new Date() } : {}),
      },
      include: {
        template: { select: { name: true, ratingScaleMax: true } },
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            managerId: true,
            department: { select: { name: true } },
            job: { select: { name: true } },
          },
        },
        responses: { orderBy: { createdAt: 'asc' } },
      },
    });
  }, { maxWait: 10000, timeout: 30000 });

  if (isSubmit) {
    await writeAudit(prisma, {
      actorId: user.id,
      action: 'PERFORMANCE_SELF_REVIEW_SUBMITTED',
      entity: 'performance_review',
      entityId: assignmentId,
      payload: { employee_id: assignment.employeeId, self_rating: updated.selfRating },
    });
  }

  return formatAssignment(updated);
}

export async function submitManagerReview(assignmentId, data, user) {
  const assignment = await prisma.performanceReviewAssignment.findUnique({
    where: { id: assignmentId },
    include: { employee: { select: { managerId: true } } },
  });
  if (!assignment || (user.organization_id && user.role !== 'SYSTEM_ADMIN' && assignment.organizationId !== user.organization_id)) {
    throw new AppError(404, 'NOT_FOUND', 'Performance review assignment not found');
  }

  if (
    user.role === 'MANAGER' &&
    assignment.reviewerId !== user.employee_id &&
    assignment.employee?.managerId !== user.employee_id
  ) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to review this employee');
  }

  const finalize = Boolean(data.finalize);
  const archive = Boolean(data.archive);
  const nextStatus = archive ? 'ARCHIVED' : finalize ? 'FINALIZED' : 'REVIEWED';

  const updated = await prisma.$transaction(async (tx) => {
    if (Array.isArray(data.responses)) {
      for (const r of data.responses) {
        await tx.performanceReviewResponse.updateMany({
          where: { assignmentId, questionId: r.question_id },
          data: {
            managerComment: r.manager_comment ?? undefined,
            managerRating: r.manager_rating !== undefined && r.manager_rating !== null ? Number(r.manager_rating) : undefined,
          },
        });
      }
    }

    return tx.performanceReviewAssignment.update({
      where: { id: assignmentId },
      data: {
        status: nextStatus,
        managerRating: data.manager_rating !== undefined && data.manager_rating !== null ? Number(data.manager_rating) : undefined,
        managerComments: data.manager_comments !== undefined ? data.manager_comments : undefined,
        managerReviewedAt: new Date(),
        ...(finalize ? { finalizedAt: new Date(), finalizedById: user.id } : {}),
        ...(archive ? { isArchived: true } : {}),
      },
      include: {
        template: { select: { name: true, ratingScaleMax: true } },
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            managerId: true,
            department: { select: { name: true } },
            job: { select: { name: true } },
          },
        },
        responses: { orderBy: { createdAt: 'asc' } },
      },
    });
  }, { maxWait: 10000, timeout: 30000 });

  await writeAudit(prisma, {
    actorId: user.id,
    action: finalize ? 'PERFORMANCE_REVIEW_FINALIZED' : 'PERFORMANCE_MANAGER_REVIEWED',
    entity: 'performance_review',
    entityId: assignmentId,
    payload: { status: nextStatus, manager_rating: updated.managerRating },
  });

  return formatAssignment(updated);
}
