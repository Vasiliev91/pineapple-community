/**
 * Хэширование паролей (bcrypt) — в БД хранится только passwordHash.
 */
import bcrypt from 'bcryptjs';

/**
 * Хэширует пароль перед сохранением.
 */
export async function hashPassword(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

/**
 * Сравнивает введённый пароль с хэшем из базы.
 */
export async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}
