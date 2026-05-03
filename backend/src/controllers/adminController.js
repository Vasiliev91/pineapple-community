/**
 * Действия модератора и супер-администратора (заявки, сводка).
 * Доступ к методам обеспечивается middleware isModeratorOrAbove на маршрутах.
 */
import { prisma } from '../lib/prisma.js';
import { assignUniqueInviteCode } from '../utils/inviteCode.js';
import { sanitizeUser } from '../utils/user.js';
import { excludeGodWhere } from '../middlewares/roles.js';

function parseUserId(value) {
  const id = Number(value);
  return Number.isInteger(id) ? id : null;
}

/**
 * GET /api/admin/pending-users
 * Все пользователи со статусом PENDING.
 */
export async function getPendingUsers(_req, res) {
  try {
    const users = await prisma.user.findMany({
      where: excludeGodWhere({ status: 'PENDING' }),
      orderBy: { createdAt: 'asc' },
      include: { profile: true },
    });
    return res.json(users.map(sanitizeUser));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке заявок' });
  }
}

/**
 * POST /api/admin/approve
 * Тело: { userId, action: 'approve' | 'reject' }
 * approve → APPROVED + пустая анкета (если ещё нет).
 * reject → статус REJECTED (учётная запись сохраняется для истории).
 *
 * Ручное одобрение: выставляем invite-код при отсутствии; если есть ожидающее InviteConfirmation — закрываем как CONFIRMED.
 */
export async function approveUser(req, res) {
  try {
    const { userId, action } = req.body;
    const id = parseUserId(userId);
    if (id == null) {
      return res.status(400).json({ message: 'Укажите корректный userId' });
    }
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ message: 'action должен быть approve или reject' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }
    if (user.status !== 'PENDING') {
      return res.status(400).json({ message: 'Заявка уже обработана' });
    }

    if (action === 'reject') {
      await prisma.inviteConfirmation.updateMany({
        where: { newUserId: id, status: 'PENDING' },
        data: { status: 'REJECTED' },
      });
      const updated = await prisma.user.update({
        where: { id },
        data: { status: 'REJECTED' },
        include: { profile: true },
      });
      return res.json(sanitizeUser(updated));
    }

    const updated = await prisma.$transaction(async (tx) => {
      let inviteCode = user.inviteCode;
      if (!inviteCode) {
        inviteCode = await assignUniqueInviteCode(tx);
      }

      const pendingInvite = await tx.inviteConfirmation.findUnique({
        where: { newUserId: id },
      });

      await tx.user.update({
        where: { id },
        data: {
          status: 'APPROVED',
          inviteCode,
          ...(pendingInvite && pendingInvite.status === 'PENDING'
            ? { invitedById: pendingInvite.inviterId }
            : {}),
        },
      });

      if (pendingInvite && pendingInvite.status === 'PENDING') {
        await tx.inviteConfirmation.update({
          where: { id: pendingInvite.id },
          data: { status: 'CONFIRMED', confirmedAt: new Date() },
        });
      }

      await tx.profile.upsert({
        where: { userId: id },
        create: {
          userId: id,
          interests: [],
          customFields: {},
        },
        update: {},
      });

      return tx.user.findUnique({
        where: { id },
        include: { profile: true },
      });
    });

    return res.json(sanitizeUser(updated));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обработке заявки' });
  }
}

/**
 * GET /api/admin/stats
 * Сводные числа по сущностям.
 */
export async function getStats(_req, res) {
  try {
    const [users, news, groups] = await Promise.all([
      prisma.user.count(),
      prisma.news.count(),
      prisma.group.count(),
    ]);
    return res.json({ users, news, groups });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке статистики' });
  }
}
