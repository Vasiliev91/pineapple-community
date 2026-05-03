/**
 * Панель супер-администратора: пользователи, роли, баны, полное удаление.
 * Учёт GOD скрыта из списков и недоступна для типовых операций.
 */
import { prisma } from '../lib/prisma.js';
import { assignUniqueInviteCode } from '../utils/inviteCode.js';
import { hashPassword } from '../utils/password.js';
import { sanitizeUser } from '../utils/user.js';
import { excludeGodWhere } from '../middlewares/roles.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';

const ROLES = ['SUPER_ADMIN', 'MODERATOR', 'MEMBER'];
const CREATE_STATUSES = ['APPROVED', 'PENDING'];
const ROLE_RANK = { MEMBER: 1, MODERATOR: 2, SUPER_ADMIN: 3 };

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

function isDemotion(fromRole, toRole) {
  return ROLE_RANK[toRole] < ROLE_RANK[fromRole];
}

function buildUserListWhere(query) {
  const { role, status, search } = query;
  const where = {};

  if (role && ROLES.includes(role)) {
    where.role = role;
  }
  if (status && ['PENDING', 'APPROVED', 'REJECTED', 'BANNED'].includes(status)) {
    where.status = status;
  }
  if (search && String(search).trim()) {
    const q = String(search).trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
    ];
  }

  return where;
}

/**
 * POST /api/superadmin/users  body: { name, email, password, role, status }
 * status: APPROVED | PENDING. Роль SUPER_ADMIN — только если вызывающий SUPER_ADMIN.
 */
export async function createUser(req, res) {
  try {
    const { name, email, password, role, status } = req.body;
    if (!email || !name || !password) {
      return res.status(400).json({ message: 'Укажите email, name и password' });
    }
    if (!role || !ROLES.includes(role)) {
      return res.status(400).json({ message: 'Укажите role: SUPER_ADMIN | MODERATOR | MEMBER' });
    }
    if (role === 'MODERATOR') {
      return res.status(400).json({
        message: 'Модераторов создавайте через раздел «Модераторы» (POST /api/superadmin/moderators)',
      });
    }
    if (!status || !CREATE_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Укажите status: APPROVED или PENDING' });
    }

    if (role === 'SUPER_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Только супер-администратор может создавать супер-администраторов' });
    }

    const existing = await prisma.user.findUnique({ where: { email: String(email).trim() } });
    if (existing) {
      return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.$transaction(async (tx) => {
      const inviteCode = await assignUniqueInviteCode(tx);
      const u = await tx.user.create({
        data: {
          email: String(email).trim(),
          name: String(name).trim(),
          passwordHash,
          role,
          status,
          inviteCode,
        },
      });
      if (status === 'APPROVED') {
        await tx.profile.upsert({
          where: { userId: u.id },
          create: {
            userId: u.id,
            interests: [],
            customFields: {},
          },
          update: {},
        });
      }
      return tx.user.findUnique({
        where: { id: u.id },
        include: { profile: true },
      });
    });

    return res.status(201).json(sanitizeUser(created));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при создании пользователя' });
  }
}

/**
 * GET /api/superadmin/users?role=&status=&search=
 */
export async function getAllUsers(req, res) {
  try {
    const where = excludeGodWhere(buildUserListWhere(req.query));
    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { profile: true },
    });
    return res.json(users.map(sanitizeUser));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке пользователей' });
  }
}

/**
 * GET /api/superadmin/users/:id
 */
export async function getUserById(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        profile: true,
        bansReceived: {
          orderBy: { createdAt: 'desc' },
          include: {
            issuer: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });
    if (!user || user.role === 'GOD') {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }
    return res.json(sanitizeUser(user));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке пользователя' });
  }
}

/**
 * PATCH /api/superadmin/users/:id/role  body: { newRole }
 */
export async function changeUserRole(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const { newRole } = req.body;
    if (!newRole || !ROLES.includes(newRole)) {
      return res.status(400).json({ message: 'Укажите newRole: SUPER_ADMIN | MODERATOR | MEMBER' });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target || target.role === 'GOD') {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    const actor = req.user;

    if (target.id === actor.id && isDemotion(actor.role, newRole)) {
      return res.status(403).json({ message: 'Нельзя понизить самого себя' });
    }

    if (target.role === 'SUPER_ADMIN' && target.id !== actor.id) {
      return res.status(403).json({ message: 'Нельзя изменить роль другого супер-администратора' });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { role: newRole },
      include: { profile: true },
    });
    return res.json(sanitizeUser(updated));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при смене роли' });
  }
}

/**
 * DELETE /api/superadmin/users/:id
 * Снимаем ограничения FK вручную, затем удаляем пользователя (каскад профиля и участий в группах).
 */
export async function deleteUser(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (id === req.user.id) {
      return res.status(403).json({ message: 'Нельзя удалить самого себя' });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target || target.role === 'GOD') {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.ban.deleteMany({
        where: { OR: [{ userId: id }, { bannedBy: id }] },
      });
      await tx.news.deleteMany({ where: { authorId: id } });
      await tx.section.deleteMany({ where: { createdBy: id } });
      await tx.group.deleteMany({ where: { createdBy: id } });
      await tx.user.delete({ where: { id } });
    });

    return res.status(204).send();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при удалении пользователя' });
  }
}

/**
 * POST /api/superadmin/users/:id/ban  body: { reason, expiresAt? }
 */
export async function banUser(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const { reason, expiresAt } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'Укажите reason' });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target || target.role === 'GOD') {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    let expires = null;
    if (expiresAt != null && expiresAt !== '') {
      const d = new Date(expiresAt);
      if (Number.isNaN(d.getTime())) {
        return res.status(400).json({ message: 'Некорректный expiresAt' });
      }
      expires = d;
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.ban.create({
        data: {
          userId: id,
          bannedBy: req.user.id,
          reason: String(reason).trim(),
          expiresAt: expires,
        },
      });
      return tx.user.update({
        where: { id },
        data: { status: 'BANNED' },
        include: {
          profile: true,
          bansReceived: {
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: { issuer: { select: { id: true, name: true, email: true } } },
          },
        },
      });
    });

    return res.status(201).json(sanitizeUser(result));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при бане пользователя' });
  }
}

/**
 * POST /api/superadmin/users/:id/unban
 */
export async function unbanUser(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      await tx.ban.deleteMany({
        where: {
          userId: id,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      });
      return tx.user.update({
        where: { id },
        data: { status: 'APPROVED' },
        include: { profile: true },
      });
    });

    return res.json(sanitizeUser(updated));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при снятии бана' });
  }
}

/**
 * GET /api/superadmin/users/banned
 */
export async function getBannedUsers(_req, res) {
  try {
    const now = new Date();
    const where = excludeGodWhere({
      OR: [
        { status: 'BANNED' },
        {
          bansReceived: {
            some: {
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
          },
        },
      ],
    });
    const users = await prisma.user.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        profile: true,
        bansReceived: {
          where: {
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          orderBy: { createdAt: 'desc' },
          include: { issuer: { select: { id: true, name: true, email: true } } },
        },
      },
    });
    return res.json(users.map(sanitizeUser));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке забаненных' });
  }
}

/**
 * POST /api/superadmin/moderators — только настоящий SUPER_ADMIN (не GOD).
 * Создание одобренного модератора с уникальным inviteCode и профилем.
 */
export async function createModerator(req, res) {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Только супер-администратор может создавать модераторов' });
    }

    const { email, name, password } = req.body;
    if (!email || !name || !password) {
      return res.status(400).json({ message: 'Укажите email, name и password' });
    }

    const existing = await prisma.user.findUnique({ where: { email: String(email).trim() } });
    if (existing) {
      return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    }

    const passwordHash = await hashPassword(password);

    const moderator = await prisma.$transaction(async (tx) => {
      const inviteCode = await assignUniqueInviteCode(tx);
      const u = await tx.user.create({
        data: {
          email: String(email).trim(),
          name: String(name).trim(),
          passwordHash,
          role: 'MODERATOR',
          status: 'APPROVED',
          inviteCode,
          profile: {
            create: {
              interests: [],
              customFields: {},
            },
          },
        },
      });
      return tx.user.findUnique({
        where: { id: u.id },
        select: { id: true, email: true, name: true, role: true, status: true, createdAt: true },
      });
    });

    await createAuditLog({
      userId: req.user.id,
      action: 'ROLE_CHANGE',
      entity: 'USER',
      entityId: moderator.id,
      newValue: { role: 'MODERATOR', email: moderator.email },
      ...getAuditMeta(req),
    });

    return res.status(201).json({
      message: 'Модератор создан',
      user: {
        id: moderator.id,
        email: moderator.email,
        name: moderator.name,
        role: moderator.role,
      },
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при создании модератора' });
  }
}

/**
 * GET /api/superadmin/moderators — список модераторов (роль GOD сюда не попадает).
 */
export async function getModerators(_req, res) {
  try {
    const moderators = await prisma.user.findMany({
      where: { role: 'MODERATOR' },
      select: { id: true, name: true, email: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(moderators);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке модераторов' });
  }
}

/**
 * DELETE /api/superadmin/moderators/:id — полное удаление учётной записи модератора.
 */
export async function deleteModerator(req, res) {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Только супер-администратор может удалять модераторов' });
    }

    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (id === req.user.id) {
      return res.status(403).json({ message: 'Нельзя удалить самого себя' });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target || target.role !== 'MODERATOR') {
      return res.status(404).json({ message: 'Модератор не найден' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.ban.deleteMany({
        where: { OR: [{ userId: id }, { bannedBy: id }] },
      });
      await tx.news.deleteMany({ where: { authorId: id } });
      await tx.section.deleteMany({ where: { createdBy: id } });
      await tx.group.deleteMany({ where: { createdBy: id } });
      await tx.user.delete({ where: { id } });
    });

    await createAuditLog({
      userId: req.user.id,
      action: 'DELETE',
      entity: 'USER',
      entityId: id,
      oldValue: { role: 'MODERATOR', email: target.email },
      ...getAuditMeta(req),
    });

    return res.json({ message: 'Модератор удалён' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при удалении модератора' });
  }
}
