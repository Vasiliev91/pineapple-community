/**
 * Мероприятия по городам (и опционально группе).
 */
import { prisma } from '../lib/prisma.js';
import { createAuditLog } from '../services/auditLogService.js';
import { canModerateGroupContent } from '../middlewares/roles.js';
import { getAuditMeta } from '../utils/auditMeta.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

const authorSelect = {
  id: true,
  name: true,
  profile: { select: { avatar: true } },
};

async function canManageEvent(req, event) {
  if (event.authorId === req.user.id) return true;
  if (req.user.role === 'SUPER_ADMIN') return true;
  if (req.user.role === 'MODERATOR') return true;
  if (event.groupId) {
    return canModerateGroupContent(req.user, event.groupId);
  }
  return false;
}

export async function getEvents(req, res) {
  try {
    const cityId = req.query.cityId != null && req.query.cityId !== '' ? parseId(req.query.cityId) : null;
    const groupId = req.query.groupId != null && req.query.groupId !== '' ? parseId(req.query.groupId) : null;
    const upcoming = req.query.upcoming === 'true';
    const past = req.query.past === 'true';
    const limit = Math.min(Number(req.query.limit) || 20, 100);

    const where = {};
    if (cityId != null) where.cityId = cityId;
    if (groupId != null) where.groupId = groupId;
    if (upcoming) {
      where.startDate = { gte: new Date() };
    }
    if (past) {
      where.endDate = { lt: new Date() };
    }

    const events = await prisma.event.findMany({
      where,
      include: {
        city: { select: { id: true, name: true, slug: true } },
        group: { select: { id: true, name: true } },
        author: { select: authorSelect },
        participants: {
          where: { status: 'REGISTERED' },
          include: { user: { select: authorSelect } },
        },
      },
      orderBy: { startDate: 'asc' },
      take: limit,
    });

    res.json(events);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении мероприятий' });
  }
}

export async function getEventById(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        city: true,
        group: true,
        author: { select: authorSelect },
        participants: {
          include: { user: { select: authorSelect } },
        },
      },
    });
    if (!event) {
      return res.status(404).json({ message: 'Мероприятие не найдено' });
    }
    res.json(event);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении мероприятия' });
  }
}

export async function createEvent(req, res) {
  try {
    const userId = req.user.id;
    const {
      title,
      description,
      cityId: rawCityId,
      groupId: rawGroupId,
      location,
      address,
      latitude,
      longitude,
      startDate,
      endDate,
      isOnline,
      onlineLink,
      maxParticipants,
      imageUrl,
    } = req.body || {};

    const cityId = parseId(rawCityId);
    if (cityId == null) {
      return res.status(400).json({ message: 'Укажите cityId' });
    }
    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Укажите название' });
    }
    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'Укажите startDate и endDate' });
    }

    const city = await prisma.city.findFirst({ where: { id: cityId, isActive: true } });
    if (!city) {
      return res.status(404).json({ message: 'Город не найден' });
    }

    const groupId = rawGroupId != null && rawGroupId !== '' ? parseId(rawGroupId) : null;
    if (groupId != null) {
      const g = await prisma.group.findUnique({ where: { id: groupId } });
      if (!g) {
        return res.status(404).json({ message: 'Группа не найдена' });
      }
    }

    const event = await prisma.event.create({
      data: {
        title: String(title).trim(),
        description: description != null ? String(description) : null,
        cityId,
        groupId,
        authorId: userId,
        location: location != null ? String(location) : null,
        address: address != null ? String(address) : null,
        latitude: latitude != null ? Number(latitude) : null,
        longitude: longitude != null ? Number(longitude) : null,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        isOnline: Boolean(isOnline),
        onlineLink: onlineLink != null ? String(onlineLink) : null,
        maxParticipants:
          maxParticipants != null && maxParticipants !== ''
            ? Math.floor(Number(maxParticipants)) || null
            : null,
        imageUrl: imageUrl != null ? String(imageUrl) : null,
      },
    });

    const meta = getAuditMeta(req);
    await createAuditLog({
      userId,
      action: 'CREATE',
      entity: 'EVENT',
      entityId: event.id,
      newValue: { title: event.title, cityId, startDate: event.startDate },
      ...meta,
    });

    res.status(201).json(event);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при создании мероприятия' });
  }
}

export async function updateEvent(req, res) {
  try {
    const id = parseId(req.params.id);
    const userId = req.user.id;
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const oldEvent = await prisma.event.findUnique({ where: { id } });
    if (!oldEvent) {
      return res.status(404).json({ message: 'Мероприятие не найдено' });
    }

    if (!(await canManageEvent(req, oldEvent))) {
      return res.status(403).json({ message: 'Нет прав на редактирование' });
    }

    const data = req.body || {};
    const updateData = {};
    if (data.title !== undefined) updateData.title = String(data.title).trim();
    if (data.description !== undefined) {
      updateData.description = data.description == null ? null : String(data.description);
    }
    if (data.location !== undefined) updateData.location = data.location == null ? null : String(data.location);
    if (data.address !== undefined) updateData.address = data.address == null ? null : String(data.address);
    if (data.latitude !== undefined) updateData.latitude = data.latitude == null ? null : Number(data.latitude);
    if (data.longitude !== undefined) updateData.longitude = data.longitude == null ? null : Number(data.longitude);
    if (data.startDate !== undefined) updateData.startDate = new Date(data.startDate);
    if (data.endDate !== undefined) updateData.endDate = new Date(data.endDate);
    if (data.isOnline !== undefined) updateData.isOnline = Boolean(data.isOnline);
    if (data.onlineLink !== undefined) {
      updateData.onlineLink = data.onlineLink == null ? null : String(data.onlineLink);
    }
    if (data.maxParticipants !== undefined) {
      updateData.maxParticipants =
        data.maxParticipants == null || data.maxParticipants === ''
          ? null
          : Math.floor(Number(data.maxParticipants)) || null;
    }
    if (data.imageUrl !== undefined) {
      updateData.imageUrl = data.imageUrl == null ? null : String(data.imageUrl);
    }

    const event = await prisma.event.update({
      where: { id },
      data: updateData,
    });

    const meta = getAuditMeta(req);
    await createAuditLog({
      userId,
      action: 'UPDATE',
      entity: 'EVENT',
      entityId: event.id,
      oldValue: { title: oldEvent.title },
      newValue: { title: event.title },
      ...meta,
    });

    res.json(event);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при обновлении мероприятия' });
  }
}

export async function deleteEvent(req, res) {
  try {
    const id = parseId(req.params.id);
    const userId = req.user.id;
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) {
      return res.status(404).json({ message: 'Мероприятие не найдено' });
    }

    if (!(await canManageEvent(req, event))) {
      return res.status(403).json({ message: 'Нет прав на удаление' });
    }

    await prisma.event.delete({ where: { id } });

    const meta = getAuditMeta(req);
    await createAuditLog({
      userId,
      action: 'DELETE',
      entity: 'EVENT',
      entityId: id,
      oldValue: { title: event.title },
      ...meta,
    });

    res.json({ message: 'Мероприятие удалено' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при удалении мероприятия' });
  }
}

export async function registerForEvent(req, res) {
  try {
    const id = parseId(req.params.id);
    const userId = req.user.id;
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) {
      return res.status(404).json({ message: 'Мероприятие не найдено' });
    }

    const existing = await prisma.eventParticipant.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });

    if (existing?.status === 'REGISTERED') {
      return res.status(400).json({ message: 'Вы уже зарегистрированы' });
    }

    if (existing?.status === 'CANCELLED') {
      const participant = await prisma.eventParticipant.update({
        where: { eventId_userId: { eventId: id, userId } },
        data: { status: 'REGISTERED', registeredAt: new Date() },
      });
      return res.json({ message: 'Регистрация восстановлена', participant });
    }

    if (event.maxParticipants != null) {
      const count = await prisma.eventParticipant.count({
        where: { eventId: id, status: 'REGISTERED' },
      });
      if (count >= event.maxParticipants) {
        return res.status(400).json({ message: 'Нет свободных мест' });
      }
    }

    const participant = await prisma.eventParticipant.create({
      data: { eventId: id, userId, status: 'REGISTERED' },
    });

    res.json({ message: 'Вы успешно зарегистрированы', participant });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при регистрации' });
  }
}

export async function cancelRegistration(req, res) {
  try {
    const id = parseId(req.params.id);
    const userId = req.user.id;
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    await prisma.eventParticipant.delete({
      where: { eventId_userId: { eventId: id, userId } },
    });

    res.json({ message: 'Регистрация отменена' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ message: 'Запись о регистрации не найдена' });
    }
    console.error(error);
    res.status(500).json({ message: 'Ошибка при отмене регистрации' });
  }
}
