/**
 * Выпуск и проверка JWT (payload: sub = userId, email, role).
 */
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

/**
 * Создаёт токен для авторизованного пользователя.
 */
export function generateToken(userId, email, role) {
  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET не задан в переменных окружения');
  }
  return jwt.sign(
    { sub: userId, email, role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES },
  );
}

/**
 * Проверяет подпись токена и возвращает payload.
 */
export function verifyToken(token) {
  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET не задан в переменных окружения');
  }
  return jwt.verify(token, JWT_SECRET);
}
