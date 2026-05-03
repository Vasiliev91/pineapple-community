/**
 * Аутентификация по JWT и проверка статуса одобрения заявки.
 */
import { prisma } from '../lib/prisma.js';
import * as jwt from '../utils/jwt.js';

/**
 * Извлекает Bearer-токен, проверяет подпись и загружает пользователя из БД в req.user.
 * req.authUserId — числовой id (Int) для удобства в контроллерах.
 */
export async function verifyToken(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Требуется авторизация (Bearer token)' });
  }
  const raw = header.slice('Bearer '.length).trim();
  try {
    const payload = jwt.verifyToken(raw);
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ message: 'Неверный идентификатор в токене' });
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(401).json({ message: 'Пользователь не найден' });
    }
    if (user.role === 'GOD' && !user.isGodMode) {
      return res.status(401).json({ message: 'Режим бога отключён' });
    }
    req.user = user;
    req.authUserId = user.id;
    req.isGodMode = user.role === 'GOD';
    next();
  } catch {
    return res.status(401).json({ message: 'Неверный или просроченный токен' });
  }
}

/**
 * Доступ только при status === APPROVED (иначе 403).
 * Использовать после verifyToken (+ при необходимости isNotBanned).
 */
export function isApproved(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role === 'GOD') {
    return next();
  }
  if (req.user.status !== 'APPROVED') {
    return res.status(403).json({ message: 'Доступ только для одобренных участников' });
  }
  next();
}
