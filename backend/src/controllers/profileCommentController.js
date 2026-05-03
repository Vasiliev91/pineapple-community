/**
 * Комментарии к анкетам (автор виден всем). Доступ: общая группа с владельцем анкеты или GOD/SUPER_ADMIN.
 */
import { prisma } from '../lib/prisma.js';

function parseId(param) {
  const n = Number(param);
  return Number.isInteger(n) ? n : null;
}

/** Есть ли хотя бы одна общая группа между двумя пользователями. */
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

async function canAccessProfileContext(viewer, profileOwnerUserId) {
  if (!viewer) return false;
  if (viewer.role === 'GOD' || viewer.role === 'SUPER_ADMIN') return true;
  return shareAtLeastOneGroup(viewer.id, profileOwnerUserId);
}

function serializeAuthor(userRow) {
  if (!userRow) return null;
  const imgMedia = (userRow.profile?.media || []).filter((m) => m.type === 'IMAGE').sort((a, b) => b.id - a.id)[0];
  return {
    id: userRow.id,
    name: userRow.name,
    avatar: userRow.profile?.avatar ?? null,
    avatarMediaId: imgMedia?.id ?? null,
  };
}

function shapeCommentRow(comment, userRatingsMap) {
  const ur = userRatingsMap.get(comment.id);
  return {
    ...comment,
    author: serializeAuthor(comment.author),
    likesCount: comment.helpfulCount,
    dislikesCount: comment.unhelpfulCount,
    userRating: ur?.type ?? null,
    replies: (comment.replies || []).map((r) => ({
      ...r,
      author: serializeAuthor(r.author),
    })),
  };
}

/** GET /api/profiles/:profileId/comments */
export async function getComments(req, res) {
  try {
    const profileId = parseId(req.params.profileId);
    const limitRaw = parseId(req.query.limit);
    const limit = Math.min(Math.max(limitRaw ?? 20, 1), 50);
    const userId = req.authUserId;

    if (profileId == null) {
      return res.status(400).json({ message: 'Некорректный профиль' });
    }

    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { id: true, userId: true },
    });
    if (!profile) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    const viewer = req.user;
    if (!(await canAccessProfileContext(viewer, profile.userId))) {
      return res.status(403).json({ message: 'Нет доступа к комментариям этого профиля' });
    }

    let beforeDate = null;
    if (req.query.before != null && req.query.before !== '') {
      beforeDate = new Date(String(req.query.before));
      if (Number.isNaN(beforeDate.getTime())) {
        return res.status(400).json({ message: 'Некорректная дата before' });
      }
    }

    const comments = await prisma.profileComment.findMany({
      where: {
        profileId,
        ...(beforeDate ? { createdAt: { lt: beforeDate } } : {}),
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            profile: { select: { avatar: true, media: true } },
          },
        },
        replies: {
          include: {
            author: {
              select: {
                id: true,
                name: true,
                profile: { select: { avatar: true, media: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
          take: 5,
        },
        _count: { select: { replies: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    const ids = comments.map((c) => c.id);
    const userRatings =
      ids.length === 0
        ? []
        : await prisma.profileCommentRating.findMany({
            where: { commentId: { in: ids }, userId },
          });

    const map = new Map(userRatings.map((r) => [r.commentId, r]));
    const shaped = comments.map((c) => shapeCommentRow(c, map));

    res.json(shaped);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при получении комментариев' });
  }
}

/** POST /api/profiles/:profileId/comments */
export async function addComment(req, res) {
  try {
    const profileId = parseId(req.params.profileId);
    const contentRaw = req.body?.content;
    const userId = req.authUserId;

    if (profileId == null) {
      return res.status(400).json({ message: 'Некорректный профиль' });
    }
    const content = typeof contentRaw === 'string' ? contentRaw.trim() : '';
    if (!content) {
      return res.status(400).json({ message: 'Введите текст комментария' });
    }

    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { id: true, userId: true },
    });
    if (!profile) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    if (!(await canAccessProfileContext(req.user, profile.userId))) {
      return res.status(403).json({ message: 'Нельзя комментировать этого пользователя' });
    }

    const comment = await prisma.profileComment.create({
      data: {
        profileId,
        authorId: userId,
        content,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            profile: { select: { avatar: true, media: true } },
          },
        },
        replies: true,
        _count: { select: { replies: true } },
      },
    });

    const shaped = shapeCommentRow(comment, new Map());
    res.status(201).json(shaped);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при добавлении комментария' });
  }
}

/** PUT /api/profiles/comments/:id */
export async function updateComment(req, res) {
  try {
    const id = parseId(req.params.id);
    const contentRaw = req.body?.content;
    const userId = req.authUserId;

    if (id == null) {
      return res.status(400).json({ message: 'Некорректный комментарий' });
    }
    const content = typeof contentRaw === 'string' ? contentRaw.trim() : '';
    if (!content) {
      return res.status(400).json({ message: 'Введите текст' });
    }

    const comment = await prisma.profileComment.findUnique({
      where: { id },
      include: {
        profile: { select: { userId: true } },
      },
    });
    if (!comment) {
      return res.status(404).json({ message: 'Комментарий не найден' });
    }

    const canEdit =
      comment.authorId === userId || req.user.role === 'SUPER_ADMIN' || req.user.role === 'GOD';
    if (!canEdit) {
      return res.status(403).json({ message: 'Нет прав на редактирование' });
    }

    const updated = await prisma.profileComment.update({
      where: { id },
      data: { content, isEdited: true, editedAt: new Date() },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            profile: { select: { avatar: true, media: true } },
          },
        },
        replies: {
          include: {
            author: {
              select: {
                id: true,
                name: true,
                profile: { select: { avatar: true, media: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
          take: 5,
        },
        _count: { select: { replies: true } },
      },
    });

    const ur = await prisma.profileCommentRating.findUnique({
      where: { commentId_userId: { commentId: id, userId } },
    });
    const shaped = shapeCommentRow(updated, new Map(ur ? [[id, ur]] : []));
    res.json(shaped);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при редактировании' });
  }
}

/** DELETE /api/profiles/comments/:id */
export async function deleteComment(req, res) {
  try {
    const id = parseId(req.params.id);
    const userId = req.authUserId;

    if (id == null) {
      return res.status(400).json({ message: 'Некорректный комментарий' });
    }

    const comment = await prisma.profileComment.findUnique({ where: { id } });
    if (!comment) {
      return res.status(404).json({ message: 'Комментарий не найден' });
    }

    const canDel =
      comment.authorId === userId || req.user.role === 'SUPER_ADMIN' || req.user.role === 'GOD';
    if (!canDel) {
      return res.status(403).json({ message: 'Нет прав на удаление' });
    }

    await prisma.profileComment.delete({ where: { id } });
    res.json({ message: 'Комментарий удалён' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при удалении' });
  }
}

/** POST /api/profiles/comments/:id/replies */
export async function addReply(req, res) {
  try {
    const commentId = parseId(req.params.id);
    const contentRaw = req.body?.content;
    const userId = req.authUserId;

    if (commentId == null) {
      return res.status(400).json({ message: 'Некорректный комментарий' });
    }
    const content = typeof contentRaw === 'string' ? contentRaw.trim() : '';
    if (!content) {
      return res.status(400).json({ message: 'Введите текст ответа' });
    }

    const parent = await prisma.profileComment.findUnique({
      where: { id: commentId },
      include: { profile: { select: { userId: true } } },
    });
    if (!parent) {
      return res.status(404).json({ message: 'Комментарий не найден' });
    }

    if (!(await canAccessProfileContext(req.user, parent.profile.userId))) {
      return res.status(403).json({ message: 'Нет доступа' });
    }

    const reply = await prisma.profileCommentReply.create({
      data: {
        commentId,
        authorId: userId,
        content,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            profile: { select: { avatar: true, media: true } },
          },
        },
      },
    });

    await prisma.profileComment.update({
      where: { id: commentId },
      data: { updatedAt: new Date() },
    });

    res.status(201).json({
      ...reply,
      author: serializeAuthor(reply.author),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при добавлении ответа' });
  }
}
