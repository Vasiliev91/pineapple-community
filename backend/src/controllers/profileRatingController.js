/**
 * Анонимный рейтинг анкеты (1–5): один голос на профиль, контур доступа как у комментариев.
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

async function canViewProfileSocial(viewer, ownerUserId) {
  if (!viewer) return false;
  if (viewer.role === 'GOD' || viewer.role === 'SUPER_ADMIN') return true;
  return shareAtLeastOneGroup(viewer.id, ownerUserId);
}

async function canRateProfile(voter, targetOwnerUserId) {
  if (!voter) return { allowed: false, reason: 'Не авторизован' };
  if (voter.id === targetOwnerUserId) {
    return { allowed: false, reason: 'Нельзя оценить свой профиль' };
  }
  if (voter.status !== 'APPROVED') {
    return { allowed: false, reason: 'Только одобренные участники могут оценивать' };
  }
  if (voter.role === 'GOD' || voter.role === 'SUPER_ADMIN') {
    return { allowed: true };
  }
  const ok = await shareAtLeastOneGroup(voter.id, targetOwnerUserId);
  if (!ok) {
    return { allowed: false, reason: 'Нужна хотя бы одна общая группа с пользователем' };
  }
  /* Лимит 10 оценок за сутки (не распространяется на GOD). */
  if (voter.role !== 'GOD') {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const todayRates = await prisma.profileRating.count({
      where: { userId: voter.id, createdAt: { gte: since } },
    });
    if (todayRates >= 10) {
      return { allowed: false, reason: 'Дневной лимит оценок профилей (10) исчерпан' };
    }
  }
  return { allowed: true };
}

async function refreshProfileAggregate(profileId) {
  const agg = await prisma.profileRating.aggregate({
    where: { profileId },
    _avg: { score: true },
    _count: { score: true },
  });
  const avg = agg._avg.score ?? 0;
  const rounded = Math.round(avg * 10) / 10;
  await prisma.profile.update({
    where: { id: profileId },
    data: {
      rating: rounded,
      ratingCount: agg._count.score ?? 0,
    },
  });
  return { rating: rounded, ratingCount: agg._count.score ?? 0 };
}

/** GET /api/profiles/:userId/rating — userId владельца анкеты */
export async function getProfileRating(req, res) {
  try {
    const ownerUserId = parseId(req.params.userId);
    if (ownerUserId == null) {
      return res.status(400).json({ message: 'Некорректный пользователь' });
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: ownerUserId },
      select: { id: true, rating: true, ratingCount: true },
    });

    if (!profile) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    if (!(await canViewProfileSocial(req.user, ownerUserId))) {
      return res.status(403).json({ message: 'Нет доступа к рейтингу этого профиля' });
    }

    const myRating = await prisma.profileRating.findUnique({
      where: {
        profileId_userId: { profileId: profile.id, userId: req.authUserId },
      },
      select: { score: true },
    });

    res.json({
      rating: profile.rating,
      ratingCount: profile.ratingCount,
      stars: Math.round(profile.rating * 10) / 10,
      /** Если не null — пользователь уже голосовал (не показывать другим). */
      myScore: myRating?.score ?? null,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при получении рейтинга' });
  }
}

/** POST /api/profiles/:userId/rate */
export async function rateProfile(req, res) {
  try {
    const ownerUserId = parseId(req.params.userId);
    const score = Number(req.body?.score);
    const voterId = req.authUserId;

    if (ownerUserId == null) {
      return res.status(400).json({ message: 'Некорректный пользователь' });
    }
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return res.status(400).json({ message: 'Оценка должна быть целым числом от 1 до 5' });
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: ownerUserId },
      select: { id: true, userId: true },
    });
    if (!profile) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    const ratingCheck = await canRateProfile(req.user, ownerUserId);
    if (!ratingCheck.allowed) {
      return res.status(403).json({ message: ratingCheck.reason });
    }

    const existing = await prisma.profileRating.findUnique({
      where: { profileId_userId: { profileId: profile.id, userId: voterId } },
    });
    if (existing) {
      return res.status(400).json({ message: 'Вы уже оценили этот профиль' });
    }

    await prisma.profileRating.create({
      data: {
        profileId: profile.id,
        userId: voterId,
        score,
      },
    });

    const { rating, ratingCount } = await refreshProfileAggregate(profile.id);

    res.status(201).json({
      message: 'Оценка сохранена',
      rating,
      ratingCount,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при сохранении оценки' });
  }
}

/** GET /api/profiles/rating-details/:userId — только GOD: кто голосовал */
export async function getRatingDetails(req, res) {
  try {
    const ownerUserId = parseId(req.params.userId);
    if (ownerUserId == null) {
      return res.status(400).json({ message: 'Некорректный пользователь' });
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: ownerUserId },
      select: { id: true },
    });
    if (!profile) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    const ratings = await prisma.profileRating.findMany({
      where: { profileId: profile.id },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json(ratings);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при получении деталей оценок' });
  }
}
