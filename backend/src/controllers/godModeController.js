/**
 * Режим «бог»: отдельная учётная запись GOD; настройка только SUPER_ADMIN (не GOD).
 */
import crypto from 'crypto';

import { prisma } from '../lib/prisma.js';
import { generateToken } from '../utils/jwt.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { sanitizeUser } from '../utils/user.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';

function randomCredentials() {
  const loginSuffix = crypto.randomBytes(6).toString('hex');
  const plainPassword = `${crypto.randomBytes(12).toString('base64url')}${crypto.randomBytes(8).toString('hex')}`;
  const godModeToken = crypto.randomBytes(32).toString('hex');
  return {
    email: `god_${loginSuffix}@god.local`,
    plainPassword,
    godModeToken,
  };
}

/** POST /api/god-mode/setup */
export async function setupGodMode(req, res) {
  try {
    const existing = await prisma.user.findFirst({
      where: { role: 'GOD' },
    });

    if (existing) {
      return res.json({
        message: 'Режим бога уже существует',
        email: existing.email,
      });
    }

    const { email, plainPassword, godModeToken } = randomCredentials();
    const passwordHash = await hashPassword(plainPassword);

    const godUser = await prisma.user.create({
      data: {
        email,
        name: 'God Mode',
        passwordHash,
        role: 'GOD',
        status: 'APPROVED',
        isGodMode: true,
        godModeToken,
      },
    });

    await createAuditLog({
      userId: req.user.id,
      action: 'CREATE',
      entity: 'USER',
      entityId: godUser.id,
      newValue: { role: 'GOD', email },
      ...getAuditMeta(req),
    });

    res.status(201).json({
      message: 'Режим бога создан',
      credentials: {
        login: godUser.email,
        password: plainPassword,
        godModeToken,
      },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при настройке режима бога' });
  }
}

/** POST /api/god-mode/login
 * JWT выпускается через общий generateToken (поле sub), чтобы работал тот же verifyToken, что и у остальных API.
 */
export async function godModeLogin(req, res) {
  try {
    const { login, password } = req.body;
    if (!login || !password) {
      return res.status(400).json({ message: 'Укажите login и password' });
    }

    const trimmed = String(login).trim();
    const godUser = await prisma.user.findFirst({
      where: {
        role: 'GOD',
        isGodMode: true,
        OR: [{ email: trimmed }, { name: trimmed }],
      },
      include: { profile: true },
    });

    if (!godUser) {
      return res.status(401).json({ message: 'Неверные учётные данные' });
    }

    const ok = await comparePassword(password, godUser.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: 'Неверные учётные данные' });
    }

    const token = generateToken(godUser.id, godUser.email, godUser.role);

    res.json({
      token,
      user: sanitizeUser(godUser),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при входе в режим бога' });
  }
}

/** GET /api/god-mode/check */
export async function checkGodMode(req, res) {
  try {
    const godUser = await prisma.user.findFirst({
      where: { role: 'GOD' },
      select: { id: true, isGodMode: true },
    });
    res.json({
      exists: !!godUser,
      isActive: godUser?.isGodMode === true,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при проверке' });
  }
}

/** POST /api/god-mode/reset */
export async function resetGodCredentials(req, res) {
  try {
    const godUser = await prisma.user.findFirst({
      where: { role: 'GOD' },
    });
    if (!godUser) {
      return res.status(404).json({ message: 'Режим бога не найден' });
    }

    const { email, plainPassword, godModeToken } = randomCredentials();
    const passwordHash = await hashPassword(plainPassword);

    await prisma.user.update({
      where: { id: godUser.id },
      data: {
        email,
        passwordHash,
        godModeToken,
        isGodMode: true,
      },
    });

    await createAuditLog({
      userId: req.user.id,
      action: 'UPDATE',
      entity: 'USER',
      entityId: godUser.id,
      oldValue: { note: 'Сброс учётных данных режима бога' },
      newValue: { email },
      ...getAuditMeta(req),
    });

    res.json({
      message: 'Учётные данные бога обновлены',
      credentials: { login: email, password: plainPassword, godModeToken },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при сбросе пароля' });
  }
}

/** POST /api/god-mode/disable */
export async function disableGodMode(req, res) {
  try {
    const godUser = await prisma.user.findFirst({
      where: { role: 'GOD' },
    });
    if (!godUser) {
      return res.status(404).json({ message: 'Режим бога не найден' });
    }

    await prisma.user.update({
      where: { id: godUser.id },
      data: { isGodMode: false },
    });

    await createAuditLog({
      userId: req.user.id,
      action: 'GOD_MODE_DISABLED',
      entity: 'USER',
      entityId: godUser.id,
      ...getAuditMeta(req),
    });

    res.json({ message: 'Режим бога отключён (вход через /god-mode/login недоступен)' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при отключении режима бога' });
  }
}
