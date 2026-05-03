/**
 * Регистрация, вход и профиль текущего пользователя.
 */
import { prisma } from '../lib/prisma.js';
import { buildBanErrorMessage, findActiveBan } from '../utils/ban.js';
import { generateToken } from '../utils/jwt.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { sanitizeUser } from '../utils/user.js';

/**
 * POST /api/auth/register
 * Пользователь без анкеты; профиль создаётся при одобрении модератором.
 */
export async function register(req, res) {
  try {
    const { email, name, password } = req.body;
    if (!email || !name || !password) {
      return res.status(400).json({ message: 'Укажите email, name и password' });
    }
    const existing = await prisma.user.findUnique({ where: { email: email.trim() } });
    if (existing) {
      return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    }
    const passwordHash = await hashPassword(password);
    await prisma.user.create({
      data: {
        email: email.trim(),
        name: name.trim(),
        passwordHash,
        role: 'MEMBER',
        status: 'PENDING',
      },
    });
    return res.status(201).json({
      message: 'Заявка отправлена. Модератор рассмотрит её.',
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
