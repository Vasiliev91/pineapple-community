/**
 * Журнал действий (только SUPER_ADMIN).
 */
import { prisma } from '../lib/prisma.js';

function parseIntSafe(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

export async function getAuditLogs(req, res) {
  try {
    const page = Math.max(1, parseIntSafe(req.query.page, 1));
    const limit = Math.min(Math.max(1, parseIntSafe(req.query.limit, 50)), 200);
    const skip = (page - 1) * limit;

    const where = {};
    if (req.query.userId != null && req.query.userId !== '') {
      where.userId = parseIntSafe(req.query.userId, NaN);
      if (!Number.isInteger(where.userId)) {
        return res.status(400).json({ message: 'Некорректный userId' });
      }
    }
    if (req.query.action != null && req.query.action !== '') {
      where.action = String(req.query.action);
    }
    if (req.query.entity != null && req.query.entity !== '') {
      where.entity = String(req.query.entity);
    }

    const createdAt = {};
    if (req.query.startDate) {
      const d = new Date(req.query.startDate);
      if (!Number.isNaN(d.getTime())) createdAt.gte = d;
    }
    if (req.query.endDate) {
      const d = new Date(req.query.endDate);
      if (!Number.isNaN(d.getTime())) createdAt.lte = d;
    }
    if (Object.keys(createdAt).length > 0) {
      where.createdAt = createdAt;
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении журнала' });
  }
}

export async function getAuditStats(req, res) {
  try {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [byAction, byEntity, lastWeek] = await Promise.all([
      prisma.auditLog.groupBy({
        by: ['action'],
        _count: { _all: true },
      }),
      prisma.auditLog.groupBy({
        by: ['entity'],
        _count: { _all: true },
      }),
      prisma.auditLog.count({
        where: { createdAt: { gte: weekAgo } },
      }),
    ]);

    res.json({ byAction, byEntity, lastWeek });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении статистики' });
  }
}
