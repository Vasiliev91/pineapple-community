/**
 * Анонимные 👍/👎 под комментарием к анкете.
 */
import { prisma } from '../lib/prisma.js';

function parseId(param) {
  const n = Number(param);
  return Number.isInteger(n) ? n : null;
}

async function shareAtLeastOneGroup(userIdA, userIdB) {
  const aGroups = await prisma.groupMember.findMany({
    where: { userId: userIdA },
    select: { groupId: true },
  });
  const ids = aGroups.map((g) => g.groupId);
  if (!ids.length) return false;
  const common = await prisma.groupMember.findFirst({
    where: { userId: userIdB, groupId: { in: ids } },
  });
  return Boolean(common);
}

async function allowProfileSocial(viewer, profileOwnerUserId) {
  if (!viewer) return false;
  if (viewer.role === 'GOD' || viewer.role === 'SUPER_ADMIN') return true;
  return shareAtLeastOneGroup(viewer.id, profileOwnerUserId);
}

/** POST /api/profiles/comments/:id/rate — body: { type: 'HELPFUL' | 'UNHELPFUL' } */
export async function rateComment(req, res) {
  try {
    const commentId = parseId(req.params.id);
    const typeRaw = req.body?.type;
    const userId = req.authUserId;

    if (commentId == null) {
      return res.status(400).json({ message: 'Некорректный комментарий' });
    }
    const type = typeRaw === 'UNHELPFUL' ? 'UNHELPFUL' : typeRaw === 'HELPFUL' ? 'HELPFUL' : null;
    if (!type) {
      return res.status(400).json({ message: 'Укажите type: HELPFUL или UNHELPFUL' });
    }

    const comment = await prisma.profileComment.findUnique({
      where: { id: commentId },
      include: { profile: { select: { userId: true } } },
    });
    if (!comment) {
      return res.status(404).json({ message: 'Комментарий не найден' });
    }

    if (!(await allowProfileSocial(req.user, comment.profile.userId))) {
      return res.status(403).json({ message: 'Нет доступа' });
    }

    if (comment.authorId === userId) {
      return res.status(403).json({ message: 'Нельзя оценить свой комментарий' });
    }

    const existing = await prisma.profileCommentRating.findUnique({
      where: { commentId_userId: { commentId, userId } },
    });

    await prisma.$transaction(async (tx) => {
      if (!existing) {
        await tx.profileCommentRating.create({
          data: { commentId, userId, type },
        });
        await tx.profileComment.update({
          where: { id: commentId },
          data:
            type === 'HELPFUL'
              ? { helpfulCount: { increment: 1 } }
              : { unhelpfulCount: { increment: 1 } },
        });
        return;
      }

      if (existing.type === type) {
        throw Object.assign(new Error('DUPLICATE_VOTE'), { code: 'DUPLICATE_VOTE' });
      }

      await tx.profileCommentRating.update({
        where: { id: existing.id },
        data: { type },
      });

      if (type === 'HELPFUL') {
        await tx.profileComment.update({
          where: { id: commentId },
          data: {
            helpfulCount: { increment: 1 },
            unhelpfulCount: { decrement: 1 },
          },
        });
      } else {
        await tx.profileComment.update({
          where: { id: commentId },
          data: {
            unhelpfulCount: { increment: 1 },
            helpfulCount: { decrement: 1 },
          },
        });
      }
    });

    res.json({ message: existing ? 'Оценка изменена' : 'Оценка сохранена' });
  } catch (e) {
    if (e?.code === 'DUPLICATE_VOTE') {
      return res.status(400).json({ message: 'Вы уже оценили этот комментарий' });
    }
    console.error(e);
    res.status(500).json({ message: 'Ошибка при оценке комментария' });
  }
}

/** DELETE /api/profiles/comments/:id/rate — снять свою оценку */
export async function removeRating(req, res) {
  try {
    const commentId = parseId(req.params.id);
    const userId = req.authUserId;

    if (commentId == null) {
      return res.status(400).json({ message: 'Некорректный комментарий' });
    }

    const comment = await prisma.profileComment.findUnique({
      where: { id: commentId },
      include: { profile: { select: { userId: true } } },
    });
    if (!comment) {
      return res.status(404).json({ message: 'Комментарий не найден' });
    }
    if (!(await allowProfileSocial(req.user, comment.profile.userId))) {
      return res.status(403).json({ message: 'Нет доступа' });
    }

    const rating = await prisma.profileCommentRating.findUnique({
      where: { commentId_userId: { commentId, userId } },
    });

    if (!rating) {
      return res.status(404).json({ message: 'Оценка не найдена' });
    }

    await prisma.$transaction([
      prisma.profileCommentRating.delete({ where: { id: rating.id } }),
      prisma.profileComment.update({
        where: { id: commentId },
        data:
          rating.type === 'HELPFUL'
            ? { helpfulCount: { decrement: 1 } }
            : { unhelpfulCount: { decrement: 1 } },
      }),
    ]);

    res.json({ message: 'Оценка удалена' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при удалении оценки' });
  }
}
