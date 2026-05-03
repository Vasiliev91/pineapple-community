/**
 * Объект для ответов API: убираем хэш пароля.
 */
export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash: _h, password: _legacy, godModeToken: _g, ...rest } = user;
  return rest;
}
