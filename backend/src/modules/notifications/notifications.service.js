import { prisma } from '../../shared/prisma.js';

export async function listNotifications(userId, orgId) {
  const conditions = [];
  if (userId) {
    conditions.push({ userId });
  }
  if (orgId) {
    conditions.push({ userId: null, organizationId: orgId });
  }

  if (conditions.length === 0) {
    return [];
  }

  return prisma.notification.findMany({
    where: conditions.length > 1 ? { OR: conditions } : conditions[0],
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
}

export async function markAsRead(id, userId) {
  return prisma.notification.updateMany({
    where: {
      id,
      OR: [{ userId }, { userId: null }],
    },
    data: { isRead: true },
  });
}

export async function markAllAsRead(userId, orgId) {
  const conditions = [];
  if (userId) {
    conditions.push({ userId });
  }
  if (orgId) {
    conditions.push({ userId: null, organizationId: orgId });
  }

  if (conditions.length === 0) {
    return { count: 0 };
  }

  return prisma.notification.updateMany({
    where: {
      ...(conditions.length > 1 ? { OR: conditions } : conditions[0]),
      isRead: false,
    },
    data: { isRead: true },
  });
}

export async function createNotification({ organizationId, userId, moduleId, title, message, type = 'INFO', link }) {
  return prisma.notification.create({
    data: {
      organizationId: organizationId || null,
      userId: userId || null,
      moduleId: moduleId || null,
      title,
      message,
      type,
      link: link || null,
      isRead: false,
    },
  });
}
