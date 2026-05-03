/**
 * Проверка глобальных ролей и вспомогательные правила «кто кем может управлять».
 */
import { prisma } from '../lib/prisma.js';

/** Доступ только для SUPER_ADMIN. */
export function isSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'GOD') {
    return res.status(403).json({ message: 'Недостаточно прав (требуется супер-администратор)' });
  }
  next();
}

/** Доступ только для SUPER_ADMIN (роль GOD не подходит — например настройка режима бога). */
export function isSuperAdminExclusive(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ message: 'Доступ только для супер-администратора' });
  }
  next();
}

/** MODERATOR или SUPER_ADMIN. */
export function isModeratorOrAbove(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role !== 'MODERATOR' && req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'GOD') {
    return res.status(403).json({ message: 'Недостаточно прав (требуется модератор или выше)' });
  }
  next();
}

/** Только роль GOD (просмотр деталей анонимных оценок и т.п.). */
export function isGod(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role !== 'GOD') {
    return res.status(403).json({ message: 'Доступ только для режима бога' });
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
  if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'GOD') return true;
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
  if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'GOD') return true;
  if (await canManageGroup(groupId, currentUser)) return true;
  const id = Number(groupId);
  const membership = await prisma.groupMember.findUnique({
    where: { userId_groupId: { userId: currentUser.id, groupId: id } },
  });
  return membership?.roleInGroup === 'MODERATOR';
}

/**
 * Фрагмент условия Prisma: не показывать учётную запись GOD в списках супер-админа.
 * @param {object} [where] — уже собранные фильтры (роль, статус, поиск).
 * @returns {object}
 */
export function excludeGodWhere(where = {}) {
  const godFilter = { role: { not: 'GOD' } };
  if (!where || typeof where !== 'object' || Object.keys(where).length === 0) {
    return godFilter;
  }
  return {
    AND: [where, godFilter],
  };
}
