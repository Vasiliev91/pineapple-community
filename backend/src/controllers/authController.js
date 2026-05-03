/**
 * Регистрация, вход и профиль текущего пользователя.
 */
import { prisma } from '../lib/prisma.js';
import { buildBanErrorMessage, findActiveBan } from '../utils/ban.js';
import { assignUniqueInviteCode, normalizeInviteCode } from '../utils/inviteCode.js';
import { generateToken } from '../utils/jwt.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { sanitizeUser } from '../utils/user.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';

/**
 * POST /api/auth/register
 *
 * Публичная регистрация доступна только для роли MEMBER:
 * новый пользователь всегда создаётся со статусом PENDING.
 *
 * Код приглашения должен принадлежать одобренному участнику с ролью
 * MEMBER, MODERATOR или SUPER_ADMIN (учётная запись GOD приглашать не может).
 * Связь с пригласившим сохраняется в invitedById; далее работает поток InviteConfirmation.
 */
export async function register(req, res) {
  try {
    const { email, name, password, inviteCode: rawInviteCode } = req.body;
    if (!email || !name || !password) {
      return res.status(400).json({ message: 'Укажите email, name и password' });
    }
    const inviteCode = normalizeInviteCode(rawInviteCode);
    if (!inviteCode || inviteCode.length < 6) {
      return res.status(400).json({ message: 'Укажите корректный код приглашения (минимум 6 символов)' });
    }

    const existing = await prisma.user.findUnique({ where: { email: email.trim() } });
    if (existing) {
      return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    }

    // Пригласить может только одобренный участник с «обычной» ролью (не GOD).
    const inviter = await prisma.user.findFirst({
      where: {
        inviteCode,
        status: 'APPROVED',
        role: { in: ['MEMBER', 'MODERATOR', 'SUPER_ADMIN'] },
      },
    });

    if (!inviter) {
      return res.status(400).json({ message: 'Неверный код приглашения' });
    }

    const passwordHash = await hashPassword(password);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.$transaction(async (tx) => {
      const myCode = await assignUniqueInviteCode(tx);

      const newUser = await tx.user.create({
        data: {
          email: email.trim(),
          name: name.trim(),
          passwordHash,
          role: 'MEMBER',
          status: 'PENDING',
          inviteCode: myCode,
          invitedById: inviter.id,
        },
      });

      const confirmation = await tx.inviteConfirmation.create({
        data: {
          inviteCode,
          newUserId: newUser.id,
          inviterId: inviter.id,
          expiresAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: inviter.id,
          type: 'INVITE_CONFIRMATION_REQUEST',
          title: 'Новая заявка на вступление',
          body: `${name.trim()} (${email.trim()}) хочет присоединиться по вашему приглашению. Подтвердите или отклоните заявку.`,
          data: {
            inviteId: confirmation.id,
            newUserId: newUser.id,
            name: name.trim(),
            email: email.trim(),
          },
        },
      });
    });

    return res.status(201).json({
      message: 'Заявка отправлена на модерацию. Дождитесь подтверждения от пригласившего.',
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка сервера при регистрации' });
  }
}

/**
 * POST /api/auth/login
 */
export async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Укажите email и password' });
    }
    const user = await prisma.user.findUnique({
      where: { email: email.trim() },
      include: { profile: true },
    });
    if (!user) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }
    const ok = await comparePassword(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }

    if (user.role === 'GOD') {
      return res.status(403).json({
        message: 'Учётная запись режима бога: используйте POST /api/god-mode/login',
      });
    }

    const ban = await findActiveBan(user.id);
    if (ban) {
      return res.status(403).json({ message: buildBanErrorMessage(ban) });
    }

    if (user.status !== 'APPROVED') {
      return res.status(403).json({
        message: 'Аккаунт не подтверждён или заблокирован',
      });
    }

    const token = generateToken(user.id, user.email, user.role);
    const safe = sanitizeUser(user);

    await createAuditLog({
      userId: user.id,
      action: 'LOGIN',
      entity: 'USER',
      entityId: user.id,
      newValue: { email: user.email },
      ...getAuditMeta(req),
    });

    return res.json({
      token,
      user: safe,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка сервера при входе' });
  }
}

/**
 * GET /api/auth/me
 */
export async function getMe(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.authUserId },
      include: { profile: true },
    });
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }
    return res.json(sanitizeUser(user));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке профиля' });
  }
}
