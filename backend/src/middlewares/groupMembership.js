/**
 * Доступ к контенту группы: SUPER_ADMIN; для неактивной группы — canManageGroup;
 * для активной — запись в GroupMember.
 */
import { prisma } from '../lib/prisma.js';
import { canManageGroup } from './roles.js';

const MEMBERS_ONLY_MSG = 'Доступ только для участников группы';

function parseId(param) {
  if (param == null || param === '') return null;
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

/**
 * @returns {Promise<{ ok: true } | { ok: false, status: number, message: string }>}
 *   Для groupId == null (глобальный контекст) — { ok: true } без запросов к БД.
 */
export async function ensureGroupReadAccess(req, groupIdOrRaw) {
  if (groupIdOrRaw == null) {
    return { ok: true };
  }

  const id = typeof groupIdOrRaw === 'number' && Number.isInteger(groupIdOrRaw)
    ? groupIdOrRaw
    : parseId(groupIdOrRaw);

  if (id == null) {
    return { ok: false, status: 400, message: 'Некорректный groupId' };
  }

  const group = await prisma.group.findUnique({ where: { id } });
  if (!group) {
    return { ok: false, status: 404, message: 'Группа не найдена' };
  }

  if (req.user.role === 'SUPER_ADMIN') {
    return { ok: true, groupId: id, group };
  }

  if (!group.isActive) {
    const can = await canManageGroup(id, req.user);
    if (!can) {
      return { ok: false, status: 403, message: 'Группа недоступна' };
    }
    return { ok: true, groupId: id, group };
  }

  const membership = await prisma.groupMember.findUnique({
    where: { userId_groupId: { userId: req.user.id, groupId: id } },
  });
  if (!membership) {
    return { ok: false, status: 403, message: MEMBERS_ONLY_MSG };
  }

  return { ok: true, groupId: id, group };
}

/**
 * Определяет groupId из :groupId, query.groupId или body.groupId.
 * Пустое / global / отсутствие — вернуть null (middleware пропускает без проверки).
 */
export function resolveGroupIdFromRequest(req) {
  if (req.params?.groupId != null && req.params.groupId !== '') {
    return req.params.groupId;
  }
  const q = req.query?.groupId;
  if (q !== undefined && q !== '' && String(q).toLowerCase() !== 'global') {
    return q;
  }
  if (req.body?.groupId !== undefined && req.body.groupId !== null && req.body.groupId !== '') {
    return req.body.groupId;
  }
  return null;
}

/**
 * После цепочки verifyToken → isNotBanned → isApproved.
 * Если groupId не задан (глобальные новости и т.п.) — next().
 */
export async function checkGroupMembership(req, res, next) {
  try {
    const raw = resolveGroupIdFromRequest(req);
    if (raw == null || raw === '' || String(raw).toLowerCase() === 'global') {
      return next();
    }

    const gate = await ensureGroupReadAccess(req, raw);
    if (!gate.ok) {
      return res.status(gate.status).json({ message: gate.message });
    }
    return next();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка проверки доступа к группе' });
  }
}
