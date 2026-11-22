import * as notificationService from './notifications.service.js';

export async function getNotifications(req, res, next) {
  try {
    const userId = req.user.id;
    const orgId = req.user.organization_id;
    const items = await notificationService.listNotifications(userId, orgId);
    const unreadCount = items.filter((n) => !n.isRead).length;

    return res.status(200).json({
      success: true,
      data: items,
      meta: { unreadCount },
    });
  } catch (err) {
    next(err);
  }
}

export async function markRead(req, res, next) {
  try {
    const { id } = req.params;
    await notificationService.markAsRead(id, req.user.id);
    return res.status(200).json({ success: true, message: 'Notification marked as read' });
  } catch (err) {
    next(err);
  }
}

export async function markAllRead(req, res, next) {
  try {
    await notificationService.markAllAsRead(req.user.id, req.user.organization_id);
    return res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
}
