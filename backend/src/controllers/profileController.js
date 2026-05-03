/**
 * Профили пользователей и загрузка аватара.
 */
import { prisma } from '../lib/prisma.js';
import { publicUploadUrl } from '../middlewares/upload.js';

const userPublic = {
  id: true,
  name: true,
  email: true,
  status: true,
  role: true,
  createdAt: true,
};

/**
 * GET /api/profiles/group/:groupId — участники группы с анкетами.
 * Доступ: middleware checkGroupMembership (участник, SUPER_ADMIN или canManageGroup для неактивной).
 */
export async function getAllProfilesByGroup(req, res) {
  try {
    const groupId = Number(req.params.groupId);
    if (!Number.isInteger(groupId)) {
      return res.status(400).json({ message: 'Некорректный groupId' });
    }

    const members = await prisma.groupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    const userIds = members.map((m) => m.userId);
    if (!userIds.length) {
      return res.json([]);
    }

    const profiles = await prisma.profile.findMany({
      where: {
        userId: { in: userIds },
        user: { status: 'APPROVED' },
      },
      include: {
        user: { select: userPublic },
        media: true,
      },
      orderBy: { id: 'asc' },
    });
    return res.json(profiles);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке анкет группы' });
  }
}

/**
 * GET /api/profiles/me
 */
export async function getMyProfile(req, res) {
  try {
    let profile = await prisma.profile.findUnique({
      where: { userId: req.authUserId },
      include: {
        user: { select: userPublic },
        media: true,
      },
    });
    if (!profile) {
      return res.status(404).json({ message: 'Профиль не найден. Дождитесь одобрения заявки.' });
    }

    /* Запись Media для старых аватаров (только путь в Profile.avatar) — чтобы работал GET /api/media/:id */
    if (profile.avatar) {
      const existingMedia = await prisma.media.findFirst({
        where: { profileId: profile.id, url: profile.avatar },
      });
      if (!existingMedia) {
        await prisma.media.create({
          data: {
            url: profile.avatar,
            type: 'IMAGE',
            profileId: profile.id,
          },
        });
        profile = await prisma.profile.findUnique({
          where: { userId: req.authUserId },
          include: {
            user: { select: userPublic },
            media: true,
          },
        });
      }
    }

    return res.json(profile);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке профиля' });
  }
}

/**
 * PATCH /api/profiles/me
 * Тело: bio?, interests? (массив), customFields? (объект). Аватар — через POST /me/avatar.
 */
export async function updateMyProfile(req, res) {
  try {
    const { bio, interests, customFields } = req.body;

    const existing = await prisma.profile.findUnique({ where: { userId: req.authUserId } });
    if (!existing) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    const data = {};
    if (bio !== undefined) {
      data.bio = bio == null || bio === '' ? null : String(bio);
    }
    if (interests !== undefined) {
      data.interests = Array.isArray(interests) ? interests.map(String) : [];
    }
    if (customFields !== undefined) {
      data.customFields = customFields && typeof customFields === 'object' ? customFields : {};
    }

    const profile = await prisma.profile.update({
      where: { userId: req.authUserId },
      data,
      include: {
        user: { select: userPublic },
        media: true,
      },
    });
    return res.json(profile);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при обновлении профиля' });
  }
}

/**
 * POST /api/profiles/me/avatar — multipart, поле avatar.
 */
export async function uploadAvatar(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Прикрепите файл (поле avatar)' });
    }

    const existing = await prisma.profile.findUnique({ where: { userId: req.authUserId } });
    if (!existing) {
      return res.status(404).json({ message: 'Профиль не найден' });
    }

    const url = publicUploadUrl('avatars', req.file.filename);

    await prisma.media.deleteMany({
      where: { profileId: existing.id, newsId: null },
    });

    await prisma.media.create({
      data: {
        url,
        type: 'IMAGE',
        profileId: existing.id,
      },
    });

    const profile = await prisma.profile.update({
      where: { userId: req.authUserId },
      data: { avatar: url },
      include: {
        user: { select: userPublic },
        media: true,
      },
    });
    return res.json(profile);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Ошибка при загрузке аватара' });
  }
}
