/**
 * Комнаты чата: список, создание, вступление, участники, роли.
 */
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';

const memberPreviewSelect = {
  take: 5,
  select: {
    user: {
      select: { id: true, name: true, profile: { select: { avatar: true } } },
    },
  },
};

const lastMessageInclude = {
  orderBy: { createdAt: 'desc' },
  take: 1,
  include: {
    author: {
      select: { id: true, name: true, profile: { select: { avatar: true } } },
    },
  },
};

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

function chatCityWhere(cid) {
  if (cid == null) return {};
  return { OR: [{ cityId: cid }, { cityId: null }] };
}

export async function getAllChats(req, res) {
  try {
    const userId = req.user.id;
    const rawCity = req.query.cityId;
    let cid = null;
    if (rawCity !== undefined && rawCity !== '' && String(rawCity).toLowerCase() !== 'global') {
      cid = parseId(rawCity);
      if (cid == null) {
        return res.status(400).json({ message: 'Некорректный cityId' });
      }
    }
    const cityClause = chatCityWhere(cid);

    /** GOD видит все активные комнаты в выбранном городе (для вкладки «Все чаты» в приложении). */
    if (req.user.role === 'GOD') {
      const allChats = await prisma.chatRoom.findMany({
        where: {
          isActive: true,
          ...cityClause,
        },
        include: {
          members: memberPreviewSelect,
          messages: lastMessageInclude,
        },
        orderBy: { updatedAt: 'desc' },
      });
      return res.json({ myChats: allChats, publicChats: [] });
    }

    const myChats = await prisma.chatRoom.findMany({
      where: {
        isActive: true,
        ...cityClause,
        members: { some: { userId } },
      },
      include: {
        members: memberPreviewSelect,
        messages: lastMessageInclude,
      },
      orderBy: { updatedAt: 'desc' },
    });

    const publicChats = await prisma.chatRoom.findMany({
      where: {
        isActive: true,
        ...cityClause,
        type: 'PUBLIC',
        members: { none: { userId } },
      },
      include: {
        members: memberPreviewSelect,
        messages: lastMessageInclude,
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ myChats, publicChats });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении чатов' });
  }
}

export async function createChat(req, res) {
  try {
    const { name, description, type, password, cityId: rawCityId } = req.body;
    const userId = req.user.id;

    let cityId = null;
    if (rawCityId !== undefined && rawCityId !== '' && rawCityId != null) {
      cityId = parseId(rawCityId);
      if (cityId == null) {
        return res.status(400).json({ message: 'Некорректный cityId' });
      }
      const city = await prisma.city.findFirst({ where: { id: cityId, isActive: true } });
      if (!city) {
        return res.status(400).json({ message: 'Город не найден' });
      }
    }

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Укажите название чата' });
    }

    const chatType = type === 'PRIVATE' || type === 'PROTECTED' ? type : 'PUBLIC';

    let hashedPassword = null;
    if (chatType === 'PROTECTED') {
      if (!password || typeof password !== 'string') {
        return res.status(400).json({ message: 'Для защищённого чата нужен пароль' });
      }
      hashedPassword = await bcrypt.hash(password, 10);
    }

    const chatRoom = await prisma.chatRoom.create({
      data: {
        name: name.trim().slice(0, 100),
        description:
          typeof description === 'string' && description.trim()
            ? description.trim()
            : null,
        type: chatType,
        password: hashedPassword,
        cityId,
        createdBy: userId,
        members: {
          create: { userId, role: 'OWNER' },
        },
      },
    });

    await createAuditLog({
      userId,
      action: 'CREATE',
      entity: 'CHAT_ROOM',
      entityId: chatRoom.id,
      newValue: { name: chatRoom.name, cityId },
      ...getAuditMeta(req),
    });

    res.status(201).json(chatRoom);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при создании чата' });
  }
}

export async function getChatById(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const member = await prisma.chatMember.findUnique({
      where: { userId_chatRoomId: { userId, chatRoomId: chatId } },
    });

    if (!member) {
      return res.status(403).json({ message: 'Вы не участник этого чата' });
    }

    const chatRoom = await prisma.chatRoom.findUnique({
      where: { id: chatId },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, profile: { select: { avatar: true } } },
            },
          },
        },
        messages: {
          take: 50,
          orderBy: { createdAt: 'desc' },
          include: {
            author: {
              select: { id: true, name: true, profile: { select: { avatar: true } } },
            },
            reactions: { include: { user: { select: { id: true, name: true } } } },
            poll: { include: { options: { orderBy: { orderIndex: 'asc' } } } },
            replyTo: {
              include: {
                author: {
                  select: { id: true, name: true, profile: { select: { avatar: true } } },
                },
              },
            },
          },
        },
      },
    });

    res.json(chatRoom);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении чата' });
  }
}

export async function joinChat(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const { password } = req.body || {};

    const chatRoom = await prisma.chatRoom.findUnique({ where: { id: chatId } });
    if (!chatRoom || !chatRoom.isActive) {
      return res.status(404).json({ message: 'Чат не найден' });
    }

    const existing = await prisma.chatMember.findUnique({
      where: { userId_chatRoomId: { userId, chatRoomId: chatId } },
    });
    if (existing) {
      return res.status(400).json({ message: 'Вы уже в этом чате' });
    }

    if (chatRoom.type === 'PROTECTED' && chatRoom.password) {
      const ok =
        typeof password === 'string' && (await bcrypt.compare(password, chatRoom.password));
      if (!ok) {
        return res.status(403).json({ message: 'Неверный пароль' });
      }
    }

    if (chatRoom.type === 'PRIVATE') {
      return res.status(403).json({ message: 'Доступ только по приглашению' });
    }

    await prisma.chatMember.create({
      data: { userId, chatRoomId: chatId, role: 'MEMBER' },
    });

    await prisma.chatRoom.update({
      where: { id: chatId },
      data: { updatedAt: new Date() },
    });

    await createAuditLog({
      userId,
      action: 'JOIN_CHAT',
      entity: 'CHAT_ROOM',
      entityId: chatId,
      newValue: { chatRoomId: chatId },
      ...getAuditMeta(req),
    });

    res.json({ message: 'Вы вступили в чат' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при вступлении в чат' });
  }
}

export async function leaveChat(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const result = await prisma.chatMember.deleteMany({
      where: { userId, chatRoomId: chatId },
    });

    if (result.count === 0) {
      return res.status(404).json({ message: 'Вы не состоите в этом чате' });
    }

    await createAuditLog({
      userId,
      action: 'LEAVE_CHAT',
      entity: 'CHAT_ROOM',
      entityId: chatId,
      oldValue: { chatRoomId: chatId },
      ...getAuditMeta(req),
    });

    res.json({ message: 'Вы покинули чат' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при выходе из чата' });
  }
}

export async function getChatMembers(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const member = await prisma.chatMember.findUnique({
      where: { userId_chatRoomId: { userId, chatRoomId: chatId } },
    });

    if (!member) {
      return res.status(403).json({ message: 'Вы не участник этого чата' });
    }

    const members = await prisma.chatMember.findMany({
      where: { chatRoomId: chatId },
      include: {
        user: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
      },
      orderBy: { joinedAt: 'asc' },
    });

    const order = { OWNER: 0, MODERATOR: 1, MEMBER: 2 };
    members.sort((a, b) => order[a.role] - order[b.role] || a.joinedAt - b.joinedAt);

    res.json(members);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении участников' });
  }
}

export async function updateMemberRole(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const targetUserId = parseId(req.params.userId);
    const { role } = req.body || {};
    const currentUserId = req.user.id;

    if (chatId == null || targetUserId == null) {
      return res.status(400).json({ message: 'Некорректные параметры' });
    }

    if (!['OWNER', 'MODERATOR', 'MEMBER'].includes(role)) {
      return res.status(400).json({ message: 'Некорректная роль' });
    }

    const currentMember = await prisma.chatMember.findUnique({
      where: { userId_chatRoomId: { userId: currentUserId, chatRoomId: chatId } },
    });

    if (!currentMember || currentMember.role !== 'OWNER') {
      return res.status(403).json({ message: 'Только создатель чата может менять роли' });
    }

    await prisma.chatMember.update({
      where: { userId_chatRoomId: { userId: targetUserId, chatRoomId: chatId } },
      data: { role },
    });

    res.json({ message: 'Роль обновлена' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при обновлении роли' });
  }
}
