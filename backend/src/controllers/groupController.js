/**
 * CRUD групп, участники и роли внутри группы.
 */
import { prisma } from '../lib/prisma.js';
import { canManageGroup, canModerateGroupContent } from '../middlewares/roles.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

function groupCityFilter(cid) {
  if (cid == null) return {};
  return { OR: [{ cityId: cid }, { cityId: null }] };
}

const memberUserSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  role: true,
};

/**
 * POST /api/groups
 * Только глобальные MODERATOR / SUPER_ADMIN (маршрут). Создатель = текущий пользователь.
 * Стартовые разделы: Новости (TEXT), Анкеты (PROFILES), Правила (TEXT).
 */
export async function createGroup(req, res) {
  try {
    const { name, description, cityId: rawCityId } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Укажите name' });
    }
    const creatorId = req.user.id;

    let cityId = null;
    if (rawCityId !== undefined && rawCityId !== '' && rawCityId != null) {
      cityId = parseId(rawCityId);
      if (cityId == null) {
        return res.status(400).json({ message: 'Некорректный cityId' });
      }
      const city = await prisma.city.findFirst({ where: { id: cityId, isActive: true } });
      if (!city) {
        return res.status(400).json({ message: 'Город не найден' });
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const group = await tx.group.create({
        data: {
          name: String(name).trim(),
          description: description != null ? String(description).trim() || null : null,
          cityId,
          createdBy: creatorId,
          members: {
            create: {
              userId: creatorId,
              roleInGroup: 'MODERATOR',
            },
          },
        },
      });

      const defaults = [
        { title: 'Новости', type: 'TEXT', orderIndex: 0 },
        { title: 'Анкеты', type: 'PROFILES', orderIndex: 1 },
        { title: 'Правила', type: 'TEXT', orderIndex: 2 },
      ];

      for (const s of defaults) {
        await tx.section.create({
          data: {
            title: s.title,
            type: s.type,
            orderIndex: s.orderIndex,
            isActive: true,
            groupId: group.id,
            cityId,
            createdBy: creatorId,
          },
        });
      }

      return tx.group.findUnique({
        where: { id: group.id },
        include: {
          creator: { select: memberUserSelect },
          members: {
            include: { user: { select: memberUserSelect } },
            orderBy: { joinedAt: 'asc' },
          },
          sections: { orderBy: { orderIndex: 'asc' } },
        },
      });
    });

    await createAuditLog({
      userId: creatorId,
      action: 'CREATE',
      entity: 'GROUP',
      entityId: result.id,
      newValue: { name: result.name, cityId },
      ...getAuditMeta(req),
    });

    return res.status(201).json(result);
  } catch (e) {
    if (e.code === 'P2002') {
      return res.status(409).json({ message: 'Группа с таким именем уже существует' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при создании группы' });
  }
}

/**
 * GET /api/groups — активные группы.
 * SUPER_ADMIN: все активные группы.
 * Остальные: только группы, где пользователь — участник (закрытое сообщество).
 */
export async function getAllGroups(req, res) {
  try {
    const currentUser = req.user;
    const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';

    const rawCity = req.query.cityId;
    let filterCityId = null;
    if (rawCity !== undefined && rawCity !== '' && String(rawCity).toLowerCase() !== 'global') {
      filterCityId = parseId(rawCity);
      if (filterCityId == null) {
        return res.status(400).json({ message: 'Некорректный cityId' });
      }
    }

    const include = {
      creator: { select: { id: true, name: true, email: true } },
      _count: { select: { members: true, sections: true } },
    };

    const cityWhere = groupCityFilter(filterCityId);

    let groups;
    if (isSuperAdmin) {
      groups = await prisma.group.findMany({
        where: { isActive: true, ...cityWhere },
        orderBy: { createdAt: 'desc' },
        include,
      });
    } else {
      const memberships = await prisma.groupMember.findMany({
        where: { userId: currentUser.id },
        include: {
          group: {
            include,
          },
        },
      });
      groups = memberships.map((m) => m.group).filter((g) => g && g.isActive);
      if (filterCityId != null) {
        groups = groups.filter((g) => g.cityId === filterCityId || g.cityId == null);
      }
      groups.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
    }

    return res.json(groups);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке групп' });
  }
}

/**
 * GET /api/groups/member?userId=
 * Группы, в которых состоит пользователь (только активные). Свой userId или SUPER_ADMIN.
 */
export async function getGroupsForMember(req, res) {
  try {
    const requestedId = parseId(req.query.userId);
    if (requestedId == null) {
      return res.status(400).json({ message: 'Укажите userId' });
    }
    if (req.user.id !== requestedId && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Нет доступа к списку групп другого пользователя' });
    }

    const rawCity = req.query.cityId;
    let filterCityId = null;
    if (rawCity !== undefined && rawCity !== '' && String(rawCity).toLowerCase() !== 'global') {
      filterCityId = parseId(rawCity);
      if (filterCityId == null) {
        return res.status(400).json({ message: 'Некорректный cityId' });
      }
    }

    const memberships = await prisma.groupMember.findMany({
      where: { userId: requestedId },
      include: {
        group: {
          include: {
            creator: { select: { id: true, name: true, email: true } },
            _count: { select: { members: true, sections: true } },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    let groups = memberships.map((m) => m.group).filter((g) => g && g.isActive);
    if (filterCityId != null) {
      groups = groups.filter((g) => g.cityId === filterCityId || g.cityId == null);
    }
    return res.json(groups);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке групп пользователя' });
  }
}

/**
 * GET /api/groups/:id/permissions
 * Права текущего пользователя в группе (для UI: публикация новостей и т.д.).
 */
export async function getGroupPermissions(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const group = await prisma.group.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ message: 'Группа не найдена' });
    }

    const canModerate = await canModerateGroupContent(req.user, id);
    const membership = await prisma.groupMember.findUnique({
      where: { userId_groupId: { userId: req.user.id, groupId: id } },
    });
    const roleInGroup = membership?.roleInGroup ?? null;

    return res.json({
      canModerateContent: canModerate,
      roleInGroup,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке прав' });
  }
}

/**
 * GET /api/groups/:id
 * Неактивную группу видит только супер-админ / создатель (управление группой).
 */
export async function getGroupById(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const group = await prisma.group.findUnique({
      where: { id },
      include: {
        creator: { select: memberUserSelect },
        members: {
          include: { user: { select: memberUserSelect } },
          orderBy: { joinedAt: 'asc' },
        },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: { creator: { select: { id: true, name: true } } },
        },
      },
    });
    if (!group) {
      return res.status(404).json({ message: 'Группа не найдена' });
    }
    if (!group.isActive) {
      const ok = await canManageGroup(id, req.user);
      if (!ok) {
        return res.status(403).json({ message: 'Группа недоступна' });
      }
    }
    return res.json(group);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке группы' });
  }
}

/**
 * PATCH /api/groups/:id  { name?, description?, isActive? }
 */
export async function updateGroup(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (!(await canManageGroup(id, req.user))) {
      return res.status(403).json({ message: 'Нет прав на изменение группы' });
    }

    const group = await prisma.group.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ message: 'Группа не найдена' });
    }

    const { name, description, isActive } = req.body;
    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (description !== undefined) data.description = String(description).trim() || null;
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const updated = await prisma.group.update({
      where: { id },
      data,
      include: {
        creator: { select: memberUserSelect },
        members: {
          include: { user: { select: memberUserSelect } },
        },
        sections: { orderBy: { orderIndex: 'asc' } },
      },
    });

    await createAuditLog({
      userId: req.user.id,
      action: 'UPDATE',
      entity: 'GROUP',
      entityId: id,
      oldValue: { name: group.name, isActive: group.isActive, cityId: group.cityId },
      newValue: {
        name: updated.name,
        isActive: updated.isActive,
        cityId: updated.cityId,
      },
      ...getAuditMeta(req),
    });

    return res.json(updated);
  } catch (e) {
    if (e.code === 'P2002') {
      return res.status(409).json({ message: 'Группа с таким именем уже существует' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обновлении группы' });
  }
}

/**
 * DELETE /api/groups/:id — разделы группы и сама группа (участники каскадом).
 */
export async function deleteGroup(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (!(await canManageGroup(id, req.user))) {
      return res.status(403).json({ message: 'Нет прав на удаление группы' });
    }

    const group = await prisma.group.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ message: 'Группа не найдена' });
    }

    await createAuditLog({
      userId: req.user.id,
      action: 'DELETE',
      entity: 'GROUP',
      entityId: id,
      oldValue: { name: group.name, cityId: group.cityId },
      ...getAuditMeta(req),
    });

    await prisma.$transaction(async (tx) => {
      await tx.section.deleteMany({ where: { groupId: id } });
      await tx.group.delete({ where: { id } });
    });

    return res.status(204).send();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при удалении группы' });
  }
}

/**
 * POST /api/groups/:id/members  { userId }
 * Только создатель группы (глобальный модератор) или SUPER_ADMIN.
 */
export async function addMemberToGroup(req, res) {
  try {
    const groupId = parseId(req.params.id);
    if (groupId == null) {
      return res.status(400).json({ message: 'Некорректный id группы' });
    }
    if (!(await canManageGroup(groupId, req.user))) {
      return res.status(403).json({ message: 'Нет прав добавлять участников' });
    }

    const userId = parseId(req.body.userId);
    if (userId == null) {
      return res.status(400).json({ message: 'Укажите userId' });
    }

    const [group, userToAdd] = await Promise.all([
      prisma.group.findUnique({ where: { id: groupId } }),
      prisma.user.findUnique({ where: { id: userId } }),
    ]);
    if (!group) {
      return res.status(404).json({ message: 'Группа не найдена' });
    }
    if (!userToAdd || userToAdd.status !== 'APPROVED') {
      return res.status(400).json({ message: 'Пользователь не найден или не одобрен' });
    }

    const member = await prisma.groupMember.create({
      data: {
        groupId,
        userId,
        roleInGroup: 'MEMBER',
      },
      include: { user: { select: memberUserSelect } },
    });
    return res.status(201).json(member);
  } catch (e) {
    if (e.code === 'P2002') {
      return res.status(409).json({ message: 'Пользователь уже в группе' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при добавлении участника' });
  }
}

/**
 * DELETE /api/groups/:id/members/:userId
 */
export async function removeMemberFromGroup(req, res) {
  try {
    const groupId = parseId(req.params.id);
    const userId = parseId(req.params.userId);
    if (groupId == null || userId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (!(await canManageGroup(groupId, req.user))) {
      return res.status(403).json({ message: 'Нет прав удалять участников' });
    }

    await prisma.groupMember.delete({
      where: { userId_groupId: { userId, groupId } },
    });
    return res.status(204).send();
  } catch (e) {
    if (e.code === 'P2025') {
      return res.status(404).json({ message: 'Участник не найден в группе' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при удалении участника' });
  }
}

/**
 * PATCH /api/groups/:id/members/:userId/role  { roleInGroup: 'MODERATOR' | 'MEMBER' }
 */
export async function assignModeratorInGroup(req, res) {
  try {
    const groupId = parseId(req.params.id);
    const userId = parseId(req.params.userId);
    if (groupId == null || userId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (!(await canManageGroup(groupId, req.user))) {
      return res.status(403).json({ message: 'Нет прав назначать модераторов группы' });
    }

    const { roleInGroup } = req.body;
    if (roleInGroup !== 'MODERATOR' && roleInGroup !== 'MEMBER') {
      return res.status(400).json({ message: 'roleInGroup: MODERATOR или MEMBER' });
    }

    const member = await prisma.groupMember.update({
      where: { userId_groupId: { userId, groupId } },
      data: { roleInGroup },
      include: { user: { select: memberUserSelect } },
    });
    return res.json(member);
  } catch (e) {
    if (e.code === 'P2025') {
      return res.status(404).json({ message: 'Участник не найден в группе' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при смене роли в группе' });
  }
}
