/**
 * Разделы в контексте групп.
 */
import { prisma } from '../lib/prisma.js';
import { ensureGroupReadAccess } from '../middlewares/groupMembership.js';
import { canModerateGroupContent } from '../middlewares/roles.js';

const VALID_TYPES = ['TEXT', 'GALLERY', 'PROFILES', 'CUSTOM'];

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

const sectionInclude = {
  creator: { select: { id: true, name: true } },
  group: { select: { id: true, name: true } },
};

async function assertEditSection(req, section) {
  if (!section.groupId) {
    return { ok: false, status: 403, message: 'Раздел без группы нельзя править через этот API' };
  }
  const can = await canModerateGroupContent(req.user, section.groupId);
  if (!can) {
    return { ok: false, status: 403, message: 'Нет прав на раздел' };
  }
  return { ok: true };
}

/**
 * GET /api/sections/group/:groupId
 */
export async function getSectionsByGroup(req, res) {
  try {
    const groupId = parseId(req.params.groupId);
    if (groupId == null) {
      return res.status(400).json({ message: 'Некорректный groupId' });
    }
    const includeInactive =
      String(req.query.includeInactive) === 'true' &&
      (await canModerateGroupContent(req.user, groupId));

    const items = await prisma.section.findMany({
      where: {
        groupId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: { orderIndex: 'asc' },
      include: { creator: { select: { id: true, name: true } } },
    });
    return res.json(items);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке разделов' });
  }
}

/**
 * GET /api/sections/:id
 */
export async function getSectionById(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const section = await prisma.section.findUnique({
      where: { id },
      include: {
        creator: { select: { id: true, name: true } },
        group: { select: { id: true, name: true } },
      },
    });
    if (!section || section.groupId == null) {
      return res.status(404).json({ message: 'Раздел не найден' });
    }

    const access = await ensureGroupReadAccess(req, section.groupId);
    if (!access.ok) {
      return res.status(access.status).json({ message: access.message });
    }

    if (!section.isActive) {
      const can = await canModerateGroupContent(req.user, section.groupId);
      if (!can) {
        return res.status(403).json({ message: 'Раздел недоступен' });
      }
    }

    let payload = section;
    if (section.type === 'GALLERY' && section.contentJson && typeof section.contentJson === 'object') {
      const rawImages = section.contentJson.images;
      if (Array.isArray(rawImages) && rawImages.length > 0) {
        const _hydratedImages = [];
        for (const entry of rawImages) {
          const raw = typeof entry === 'string' ? entry : entry?.url;
          if (!raw || typeof raw !== 'string') {
            _hydratedImages.push({ url: raw ?? '', mediaId: null });
            continue;
          }
          let pathKey = raw.trim();
          const idx = pathKey.indexOf('/uploads/');
          if (idx >= 0) {
            pathKey = pathKey.slice(idx);
          }
          let mediaId = null;
          if (pathKey.startsWith('/uploads/')) {
            const m = await prisma.media.findFirst({ where: { url: pathKey } });
            mediaId = m?.id ?? null;
          }
          _hydratedImages.push({ url: raw, mediaId });
        }
        payload = {
          ...section,
          contentJson: {
            ...section.contentJson,
            _hydratedImages,
          },
        };
      }
    }

    return res.json(payload);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке раздела' });
  }
}

/**
 * POST /api/sections/group/:groupId
 */
export async function createSection(req, res) {
  try {
    const groupId = parseId(req.params.groupId);
    if (groupId == null) {
      return res.status(400).json({ message: 'Некорректный groupId' });
    }

    if (!(await canModerateGroupContent(req.user, groupId))) {
      return res.status(403).json({ message: 'Нет прав создавать разделы в этой группе' });
    }

    const { title, type, orderIndex, isActive, contentJson } = req.body;
    if (!title || !type) {
      return res.status(400).json({ message: `Укажите title и type (${VALID_TYPES.join(' | ')})` });
    }
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Некорректный type' });
    }

    const item = await prisma.section.create({
      data: {
        title: String(title).trim(),
        type,
        orderIndex: orderIndex != null ? Number(orderIndex) : 0,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
        contentJson: contentJson !== undefined ? contentJson : undefined,
        groupId,
        createdBy: req.authUserId,
      },
      include: sectionInclude,
    });
    return res.status(201).json(item);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при создании раздела' });
  }
}

/**
 * PUT /api/sections/group/:groupId/reorder
 * body: { orders: [{ id, orderIndex }, ...] } — только разделы этой группы.
 */
export async function reorderSections(req, res) {
  try {
    const groupId = parseId(req.params.groupId);
    if (groupId == null) {
      return res.status(400).json({ message: 'Некорректный groupId' });
    }

    if (!(await canModerateGroupContent(req.user, groupId))) {
      return res.status(403).json({ message: 'Нет прав менять порядок разделов' });
    }

    const { orders } = req.body;
    if (!Array.isArray(orders) || !orders.length) {
      return res.status(400).json({ message: 'Ожидается массив orders' });
    }

    const ids = orders.map((o) => Number(o.id));
    const groupSectionIds = await prisma.section.findMany({
      where: { groupId },
      select: { id: true },
    });
    const allowed = new Set(groupSectionIds.map((s) => s.id));
    for (const o of orders) {
      if (!allowed.has(Number(o.id))) {
        return res.status(400).json({ message: 'Некорректные id разделов для этой группы' });
      }
    }

    await prisma.$transaction(
      orders.map((o) =>
        prisma.section.update({
          where: { id: Number(o.id) },
          data: { orderIndex: Number(o.orderIndex) },
        }),
      ),
    );

    const items = await prisma.section.findMany({
      where: { groupId },
      orderBy: { orderIndex: 'asc' },
      include: { creator: { select: { id: true, name: true } } },
    });
    return res.json(items);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при изменении порядка разделов' });
  }
}

/**
 * PUT /api/sections/:id
 */
export async function updateSection(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const existing = await prisma.section.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: 'Раздел не найден' });
    }

    const perm = await assertEditSection(req, existing);
    if (!perm.ok) {
      return res.status(perm.status).json({ message: perm.message });
    }

    const { title, type, orderIndex, isActive, contentJson } = req.body;
    const data = {};
    if (title !== undefined) data.title = String(title).trim();
    if (type !== undefined) {
      if (!VALID_TYPES.includes(type)) {
        return res.status(400).json({ message: 'Некорректный type' });
      }
      data.type = type;
    }
    if (orderIndex !== undefined) data.orderIndex = Number(orderIndex);
    if (isActive !== undefined) data.isActive = Boolean(isActive);
    if (contentJson !== undefined) data.contentJson = contentJson;

    const item = await prisma.section.update({
      where: { id },
      data,
      include: sectionInclude,
    });
    return res.json(item);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обновлении раздела' });
  }
}

/**
 * DELETE /api/sections/:id
 */
export async function deleteSection(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const existing = await prisma.section.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: 'Раздел не найден' });
    }

    const perm = await assertEditSection(req, existing);
    if (!perm.ok) {
      return res.status(perm.status).json({ message: perm.message });
    }

    await prisma.section.delete({ where: { id } });
    return res.status(204).send();
  } catch (e) {
    if (e.code === 'P2025') {
      return res.status(404).json({ message: 'Раздел не найден' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при удалении раздела' });
  }
}
