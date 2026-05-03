/**
 * Внутриигровые уведомления (без push).
 */
import { prisma } from '../lib/prisma.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * GET /api/notifications
 */
export async function getNotifications(req, res) {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(notifications);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке уведомлений' });
  }
}

/**
 * GET /api/notifications/unread-count
 */
export async function getUnreadCount(req, res) {
  try {
    const count = await prisma.notification.count({
      where: { userId: req.user.id, isRead: false },
    });
    return res.json({ count });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при подсчёте уведомлений' });
  }
}

/**
 * PATCH /api/notifications/:id/read
 */
export async function markAsRead(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const result = await prisma.notification.updateMany({
      where: { id, userId: req.user.id },
      data: { isRead: true },
    });

    if (result.count === 0) {
      return res.status(404).json({ message: 'Уведомление не найдено' });
    }

    return res.json({ message: 'Уведомление отмечено прочитанным' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обновлении' });
  }
}

/**
 * POST /api/notifications/mark-all-read
 */
export async function markAllAsRead(req, res) {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    return res.json({ message: 'Все уведомления отмечены прочитанными' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обновлении' });
  }
}
