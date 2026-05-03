/**
 * Запись в журнал аудита (не блокирует основной поток при ошибке записи).
 */
import { prisma } from '../lib/prisma.js';

/**
 * @param {object} params
 * @param {number} params.userId
 * @param {string} params.action
 * @param {string} params.entity
 * @param {number|null} [params.entityId]
 * @param {unknown} [params.oldValue]
 * @param {unknown} [params.newValue]
 * @param {string|null} [params.ipAddress]
 * @param {string|null} [params.userAgent]
 */
export async function createAuditLog({
  userId,
  action,
  entity,
  entityId,
  oldValue,
  newValue,
  ipAddress,
  userAgent,
}) {
  try {
    const actor = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (actor?.role === 'GOD') {
      return;
    }

    await prisma.auditLog.create({
      data: {
        userId,
        action,
        entity,
        entityId: entityId ?? undefined,
        oldValue: oldValue !== undefined ? JSON.parse(JSON.stringify(oldValue)) : undefined,
        newValue: newValue !== undefined ? JSON.parse(JSON.stringify(newValue)) : undefined,
        ipAddress: ipAddress ?? undefined,
        userAgent: userAgent ?? undefined,
      },
    });
  } catch (error) {
    console.error('Audit log error:', error);
  }
}
