/**
 * Реферальные коды и подтверждение приглашений.
 */
import { prisma } from '../lib/prisma.js';
import { assignUniqueInviteCode } from '../utils/inviteCode.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * GET /api/invite/my-code — свой код (при отсутствии в БД — создаётся).
 */
export async function getMyInviteCode(req, res) {
  try {
    let user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user?.inviteCode) {
      const code = await assignUniqueInviteCode(prisma);
      user = await prisma.user.update({
        where: { id: req.user.id },
        data: { inviteCode: code },
      });
    }
    return res.json({ inviteCode: user.inviteCode });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Не удалось получить код приглашения' });
  }
}

/**
 * GET /api/invite/my-invites — кому вы отправили приглашение (записи InviteConfirmation).
 */
export async function getMyInvites(req, res) {
  try {
    const invites = await prisma.inviteConfirmation.findMany({
      where: { inviterId: req.user.id },
      include: {
        newUser: {
          select: { id: true, name: true, email: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(invites);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке приглашений' });
  }
}

/**
 * POST /api/invite/confirm/:inviteId
 */
export async function confirmInvite(req, res) {
  try {
    const inviteId = parseId(req.params.inviteId);
    if (inviteId == null) {
      return res.status(400).json({ message: 'Некорректный inviteId' });
    }

    const invitation = await prisma.inviteConfirmation.findFirst({
      where: {
        id: inviteId,
        inviterId: req.user.id,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
    });

    if (!invitation) {
      return res.status(404).json({ message: 'Приглашение не найдено или истекло' });
    }

    const inviterName = req.user.name;

    await prisma.$transaction(async (tx) => {
      await tx.inviteConfirmation.update({
        where: { id: invitation.id },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });

      await tx.user.update({
        where: { id: invitation.newUserId },
        data: {
          status: 'APPROVED',
          invitedById: req.user.id,
        },
      });

      await tx.profile.upsert({
        where: { userId: invitation.newUserId },
        create: {
          userId: invitation.newUserId,
          interests: [],
          customFields: {},
        },
        update: {},
      });

      await tx.notification.create({
        data: {
          userId: invitation.newUserId,
          type: 'INVITE_CONFIRMED',
          title: 'Приглашение подтверждено',
          body: `${inviterName} подтвердил вашу заявку. Теперь вы можете войти в приложение.`,
          data: { inviterId: req.user.id },
        },
      });

      await tx.notification.create({
        data: {
          userId: invitation.newUserId,
          type: 'WELCOME',
          title: 'Добро пожаловать в Pineapple Community!',
          body: 'Вы успешно прошли подтверждение приглашения. Изучите группы и правила сообщества.',
          data: {},
        },
      });
    });

    return res.json({ message: 'Приглашение подтверждено' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при подтверждении' });
  }
}

/**
 * POST /api/invite/reject/:inviteId
 */
export async function rejectInvite(req, res) {
  try {
    const inviteId = parseId(req.params.inviteId);
    if (inviteId == null) {
      return res.status(400).json({ message: 'Некорректный inviteId' });
    }

    const invitation = await prisma.inviteConfirmation.findFirst({
      where: {
        id: inviteId,
        inviterId: req.user.id,
        status: 'PENDING',
      },
    });

    if (!invitation) {
      return res.status(404).json({ message: 'Приглашение не найдено' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.inviteConfirmation.update({
        where: { id: invitation.id },
        data: { status: 'REJECTED' },
      });

      await tx.user.update({
        where: { id: invitation.newUserId },
        data: { status: 'REJECTED' },
      });

      await tx.notification.create({
        data: {
          userId: invitation.newUserId,
          type: 'INVITE_REJECTED',
          title: 'Заявка отклонена',
          body: 'Ваша заявка была отклонена пригласившим. Для вступления нужен новый код приглашения.',
          data: {},
        },
      });
    });

    return res.json({ message: 'Приглашение отклонено' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при отклонении' });
  }
}
