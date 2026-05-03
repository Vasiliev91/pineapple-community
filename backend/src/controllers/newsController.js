/**
 * Новости: глобальные (groupId = null) и привязка к группе.
 */
import { prisma } from '../lib/prisma.js';
import { ensureGroupReadAccess } from '../middlewares/groupMembership.js';
import { canModerateGroupContent } from '../middlewares/roles.js';
import { mediaTypeFromMimetype, publicUploadUrl } from '../middlewares/upload.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

/** Доступ к новости по её groupId (null — глобальная новость). */
async function assertCanReadNewsItem(req, news) {
  const gate = await ensureGroupReadAccess(req, news.groupId);
  if (!gate.ok) {
    return { ok: false, status: gate.status, message: gate.message };
  }
  return { ok: true };
}

async function canUpdateNews(req, news) {
  if (news.authorId === req.user.id) return true;
  if (req.user.role === 'SUPER_ADMIN') return true;
  if (news.groupId && (await canModerateGroupContent(req.user, news.groupId))) return true;
  return false;
}

async function canDeleteNews(req, news) {
  if (req.user.role === 'SUPER_ADMIN') return true;
  if (news.authorId === req.user.id) return true;
  if (news.groupId && (await canModerateGroupContent(req.user, news.groupId))) return true;
  return false;
}

/**
 * GET /api/news?groupId=
 * Без groupId (или groupId=global) — только глобальные новости (groupId null).
 */
export async function getNewsForGroup(req, res) {
  try {
    const raw = req.query.groupId;
    let groupId = null;
    if (raw !== undefined && raw !== '' && String(raw).toLowerCase() !== 'global') {
      groupId = parseId(raw);
      if (groupId == null) {
        return res.status(400).json({ message: 'Некорректный groupId' });
      }
    }

    const where = groupId == null ? { groupId: null } : { groupId };
    const items = await prisma.news.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, name: true } },
        media: true,
      },
    });
    return res.json(items);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке новостей' });
  }
}

/**
 * GET /api/news/:id
 */
export async function getNewsById(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const item = await prisma.news.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, name: true } },
        media: true,
      },
    });
    if (!item) {
      return res.status(404).json({ message: 'Новость не найдена' });
    }
    const gate = await assertCanReadNewsItem(req, item);
    if (!gate.ok) {
      return res.status(gate.status).json({ message: gate.message });
    }
    return res.json(item);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке новости' });
  }
}

/**
 * POST /api/news
 * Тело JSON: title, content, groupId (обязательно — новость привязано к группе).
 */
export async function createNews(req, res) {
  try {
    const { title, content, groupId: bodyGroupId } = req.body;
    if (!title || !content) {
      return res.status(400).json({ message: 'Укажите title и content' });
    }
    const gid = parseId(bodyGroupId);
    if (gid == null) {
      return res.status(400).json({ message: 'Укажите groupId группы' });
    }

    if (!(await canModerateGroupContent(req.user, gid))) {
      return res.status(403).json({ message: 'Нет прав публиковать новости в этой группе' });
    }

    const group = await prisma.group.findUnique({ where: { id: gid } });
    if (!group) {
      return res.status(404).json({ message: 'Группа не найдена' });
    }

    const item = await prisma.news.create({
      data: {
        title: String(title).trim(),
        content: String(content),
        authorId: req.authUserId,
        groupId: gid,
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, name: true } },
        media: true,
      },
    });
    return res.status(201).json(item);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при создании новости' });
  }
}

/**
 * PUT /api/news/:id
 */
export async function updateNews(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const existing = await prisma.news.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: 'Новость не найдена' });
    }

    if (!(await canUpdateNews(req, existing))) {
      return res.status(403).json({ message: 'Нет прав редактировать новость' });
    }

    const { title, content } = req.body;
    const item = await prisma.news.update({
      where: { id },
      data: {
        ...(title !== undefined ? { title: String(title).trim() } : {}),
        ...(content !== undefined ? { content: String(content) } : {}),
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, name: true } },
        media: true,
      },
    });
    return res.json(item);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обновлении новости' });
  }
}

/**
 * DELETE /api/news/:id
 */
export async function deleteNews(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const existing = await prisma.news.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: 'Новость не найдена' });
    }
    if (!(await canDeleteNews(req, existing))) {
      return res.status(403).json({ message: 'Нет прав удалить новость' });
    }
    await prisma.news.delete({ where: { id } });
    return res.status(204).send();
  } catch (e) {
    if (e.code === 'P2025') {
      return res.status(404).json({ message: 'Новость не найдена' });
    }
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при удалении новости' });
  }
}

/**
 * POST /api/news/:id/media — multipart, поле file.
 */
export async function uploadNewsMedia(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'Прикрепите файл (поле file)' });
    }

    const news = await prisma.news.findUnique({ where: { id } });
    if (!news) {
      return res.status(404).json({ message: 'Новость не найдена' });
    }
    if (!(await canUpdateNews(req, news))) {
      return res.status(403).json({ message: 'Нет прав добавлять медиа к новости' });
    }

    const url = publicUploadUrl('news', req.file.filename);
    const mtype = mediaTypeFromMimetype(req.file.mimetype);

    const media = await prisma.media.create({
      data: {
        url,
        type: mtype,
        newsId: id,
      },
    });

    const updated = await prisma.news.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, name: true } },
        media: true,
      },
    });
    return res.status(201).json({ media, news: updated });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке медиа' });
  }
}
