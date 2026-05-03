/**
 * Работа с банами в БД (общая логика для login и middleware).
 */
import { prisma } from '../lib/prisma.js';

function formatUntil(expiresAt) {
  if (!expiresAt) return 'навсегда';
  try {
    return expiresAt.toISOString();
  } catch {
    return String(expiresAt);
  }
}

/** Активный бан: срок не вышел или бессрочный. */
export async function findActiveBan(userId) {
  const now = new Date();
  return prisma.ban.findFirst({
    where: {
      userId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { createdAt: 'desc' },
  });
}

export function buildBanErrorMessage(ban) {
  const until = formatUntil(ban.expiresAt);
  return `Аккаунт заблокирован. Причина: ${ban.reason}. До: ${until}`;
}
