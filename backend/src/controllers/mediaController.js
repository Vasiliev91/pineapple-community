/**
 * Отдача медиафайлов только авторизованным пользователям с проверкой прав (без JWT в URL).
 */
import fs from 'fs';
import path from 'path';

import { prisma } from '../lib/prisma.js';
import { ensureGroupReadAccess } from '../middlewares/groupMembership.js';
import { UPLOAD_ROOT } from '../middlewares/upload.js';
import { getContentType } from '../utils/getContentType.js';

function parseMediaId(param) {
  const id = Number(param);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Проверка: абсолютный путь файла лежит внутри UPLOAD_ROOT (без обхода через ..). */
function isPathInsideUploadRoot(absFilePath) {
  const resolvedFile = path.resolve(absFilePath);
  const resolvedRoot = path.resolve(UPLOAD_ROOT);
  const rel = path.relative(resolvedRoot, resolvedFile);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return false;
  }
  return true;
}

/**
 * Преобразует значение Media.url (/uploads/...) в абсолютный путь на диске или null.
 */
export function resolveAbsoluteFileFromMediaUrl(storedUrl) {
  if (!storedUrl || typeof storedUrl !== 'string') return null;
  const u = storedUrl.trim();
  if (!u.startsWith('/uploads/')) return null;
  const relative = u.slice('/uploads/'.length);
  const abs = path.resolve(UPLOAD_ROOT, relative);
  if (!isPathInsideUploadRoot(abs)) return null;
  return abs;
}

async function assertCanReadMedia(req, media) {
  if (media.newsId != null) {
    const news = await prisma.news.findUnique({
      where: { id: media.newsId },
      select: { groupId: true },
    });
    if (!news) {
      return { ok: false, status: 404, message: 'Новость не найдена' };
    }
    const gate = await ensureGroupReadAccess(req, news.groupId);
    if (!gate.ok) {
      return { ok: false, status: gate.status, message: gate.message };
    }
    return { ok: true };
  }

  if (media.profileId != null) {
    const profile = await prisma.profile.findUnique({
      where: { id: media.profileId },
      select: { userId: true },
    });
    if (!profile) {
      return { ok: false, status: 404, message: 'Профиль не найден' };
    }
    if (req.user.role === 'SUPER_ADMIN') {
      return { ok: true };
    }
    if (profile.userId === req.user.id) {
      return { ok: true };
    }
    return { ok: false, status: 403, message: 'Нет доступа к этому файлу' };
  }

  return { ok: false, status: 403, message: 'Медиа не привязано к новости или профилю' };
}

/**
 * GET /api/media/:id — файл с диска при успешной авторизации и проверке прав.
 */
export async function getMediaFile(req, res) {
  try {
    const id = parseMediaId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id медиа' });
    }

    const media = await prisma.media.findUnique({ where: { id } });
    if (!media) {
      return res.status(404).json({ message: 'Файл не найден' });
    }

    const perm = await assertCanReadMedia(req, media);
    if (!perm.ok) {
      return res.status(perm.status).json({ message: perm.message });
    }

    const absPath = resolveAbsoluteFileFromMediaUrl(media.url);
    if (!absPath || !fs.existsSync(absPath)) {
      return res.status(404).json({ message: 'Файл отсутствует на диске' });
    }

    const ct = getContentType(absPath);
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.sendFile(absPath);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при отдаче файла' });
  }
}
