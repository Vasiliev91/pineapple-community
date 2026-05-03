/**
 * Генерация уникальных кодов приглашения (латиница без похожих символов + цифры).
 */
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(length = 8) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return code;
}

/**
 * Нормализация кода из ввода пользователя (регистр не важен).
 */
export function normalizeInviteCode(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Генерирует код, которого ещё нет в User.inviteCode (через переданный клиент транзакции или prisma).
 */
export async function assignUniqueInviteCode(client) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const code = generateInviteCode(8);
    const clash = await client.user.findUnique({ where: { inviteCode: code } });
    if (!clash) return code;
  }
  throw new Error('Не удалось сгенерировать уникальный invite-код');
}
