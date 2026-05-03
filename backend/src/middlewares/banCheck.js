/**
 * Проверка активного бана после авторизации (Bearer + пользователь в req).
 */
import { buildBanErrorMessage, findActiveBan } from '../utils/ban.js';

export async function isNotBanned(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Не авторизован' });
  }
  if (req.user.role === 'GOD') {
    return next();
  }
  try {
    const ban = await findActiveBan(req.user.id);
    if (ban) {
      return res.status(403).json({
        message: buildBanErrorMessage(ban),
      });
    }
    next();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка проверки бана' });
  }
}
