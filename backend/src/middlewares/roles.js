/**
 * Проверка глобальных ролей и вспомогательные правила «кто кем может управлять».
 */
import { prisma } from '../lib/prisma.js';

/** Доступ только для SUPER_ADMIN. */
export function isSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ message: 'Недостаточно прав (требуется супер-администратор)' });
  }
  next();
}

/** MODERATOR или SUPER_ADMIN. */
export function isModeratorOrAbove(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role !== 'MODERATOR' && req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ message: 'Недостаточно прав (требуется модератор или выше)' });
  }
  next();
}

/**
 * Могу ли я как currentUser управлять группой groupId.
 * - SUPER_ADMIN — да.
 * - MODERATOR — только если я создатель группы (Group.createdBy).
 * - MEMBER — нет.
 */
export async function canManageGroup(groupId, currentUser) {
  if (!currentUser) return false;
  if (currentUser.role === 'SUPER_ADMIN') return true;
  if (currentUser.role === 'MEMBER') return false;
  if (currentUser.role === 'MODERATOR') {
    const id = Number(groupId);
    const group = await prisma.group.findUnique({ where: { id } });
    if (!group) return false;
    return group.createdBy === currentUser.id;
  }
  return false;
}

/**
 * Право на разделы и контент группы: супер-админ, создатель группы или модератор внутри группы.
 */
export async function canModerateGroupContent(currentUser, groupId) {
  if (!currentUser) return false;
  if (currentUser.role === 'SUPER_ADMIN') return true;
  if (await canManageGroup(groupId, currentUser)) return true;
  const id = Number(groupId);
  const membership = await prisma.groupMember.findUnique({
    where: { userId_groupId: { userId: currentUser.id, groupId: id } },
  });
  return membership?.roleInGroup === 'MODERATOR';
}
