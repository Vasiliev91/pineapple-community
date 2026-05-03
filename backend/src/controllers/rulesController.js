/**
 * Глобальные правила сообщества (модель Rule).
 */
import { prisma } from '../lib/prisma.js';

async function getSingletonRule() {
  return prisma.rule.findFirst({ orderBy: { id: 'asc' } });
}

/**
 * GET /api/rules
 */
export async function getRules(_req, res) {
  try {
    const rule = await getSingletonRule();
    if (!rule) {
      return res.json({ id: null, content: '', updatedAt: null });
    }
    return res.json({
      id: rule.id,
      content: rule.content,
      updatedAt: rule.updatedAt,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке правил' });
  }
}

/**
 * PUT /api/rules  { content: string }
 * Только SUPER_ADMIN (цепочка в маршруте).
 */
export async function updateRules(req, res) {
  try {
    const { content } = req.body;
    if (content === undefined) {
      return res.status(400).json({ message: 'Укажите content' });
    }
    const text = content == null ? '' : String(content);

    let rule = await getSingletonRule();
    if (!rule) {
      rule = await prisma.rule.create({ data: { content: text } });
    } else {
      rule = await prisma.rule.update({
        where: { id: rule.id },
        data: { content: text },
      });
    }

    return res.json({
      id: rule.id,
      content: rule.content,
      updatedAt: rule.updatedAt,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при сохранении правил' });
  }
}
