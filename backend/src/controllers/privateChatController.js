/**
 * Приватные чаты (личные и группы): только участники; GOD видит всё.
 */
import { prisma } from '../lib/prisma.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';
import { emitToPrivateChat } from '../socket/ioRegistry.js';

function parseId(param) {
  const n = Number(param);
  return Number.isInteger(n) ? n : null;
}

const memberInclude = {
  members: {
    include: {
      user: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
    },
  },
  messages: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    include: {
      author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
    },
  },
};

const messageInclude = {
  author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
  replyTo: {
    include: {
      author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
    },
  },
};

function isGod(req) {
  return req.user?.role === 'GOD';
}

async function assertPrivateChatMember(chatId, userId) {
  return prisma.privateChatMember.findUnique({
    where: { chatId_userId: { chatId, userId } },
  });
}

/** GET /api/private-chats/my */
export async function getMyPrivateChats(req, res) {
  try {
    const userId = req.user.id;
    const chats = isGod(req)
      ? await prisma.privateChat.findMany({
          where: { isActive: true },
          include: memberInclude,
          orderBy: { updatedAt: 'desc' },
        })
      : await prisma.privateChat.findMany({
          where: {
            isActive: true,
            members: { some: { userId } },
          },
          include: memberInclude,
          orderBy: { updatedAt: 'desc' },
        });

    res.json(chats);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при получении чатов' });
  }
}

/** POST /api/private-chats/direct/:targetUserId */
export async function createOrGetDirectChat(req, res) {
  try {
    const targetUserId = parseId(req.params.targetUserId);
    const currentUserId = req.user.id;
    if (targetUserId == null) {
      return res.status(400).json({ message: 'Некорректный пользователь' });
    }
    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'Нельзя создать чат с самим собой' });
    }

    const target = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    const candidates = await prisma.privateChat.findMany({
      where: {
        type: 'DIRECT',
        isActive: true,
        AND: [
          { members: { some: { userId: currentUserId } } },
          { members: { some: { userId: targetUserId } } },
        ],
      },
      include: { members: true },
    });

    const existing = candidates.find((c) => c.members.length === 2);
    if (existing) {
      const chat = await prisma.privateChat.findUnique({
        where: { id: existing.id },
        include: {
          members: {
            include: {
              user: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
            },
          },
        },
      });
      return res.json(chat);
    }

    const chat = await prisma.privateChat.create({
      data: {
        type: 'DIRECT',
        createdBy: currentUserId,
        members: {
          create: [
            { userId: currentUserId, role: 'OWNER' },
            { userId: targetUserId, role: 'MEMBER' },
          ],
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
          },
        },
      },
    });

    await createAuditLog({
      userId: currentUserId,
      action: 'PRIVATE_CHAT_CREATE',
      entity: 'PRIVATE_CHAT',
      entityId: chat.id,
      newValue: { type: 'DIRECT', targetUserId },
      ...getAuditMeta(req),
    });

    res.status(201).json(chat);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при создании чата' });
  }
}

/** POST /api/private-chats/group */
export async function createGroupChat(req, res) {
  try {
    const { name, memberIds } = req.body;
    const currentUserId = req.user.id;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Укажите название группы' });
    }
    const rawIds = Array.isArray(memberIds) ? memberIds : [];
    const extraIds = [...new Set(rawIds.map((x) => parseId(x)).filter((id) => id != null && id !== currentUserId))];

    const chat = await prisma.privateChat.create({
      data: {
        type: 'GROUP',
        name: name.trim(),
        createdBy: currentUserId,
        members: {
          create: [
            { userId: currentUserId, role: 'OWNER' },
            ...extraIds.map((id) => ({ userId: id, role: 'MEMBER' })),
          ],
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
          },
        },
      },
    });

    await createAuditLog({
      userId: currentUserId,
      action: 'PRIVATE_CHAT_CREATE',
      entity: 'PRIVATE_CHAT',
      entityId: chat.id,
      newValue: { type: 'GROUP', name: name.trim(), memberCount: chat.members.length },
      ...getAuditMeta(req),
    });

    res.status(201).json(chat);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при создании группы' });
  }
}

/** GET /api/private-chats/:id/messages */
export async function getPrivateMessages(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    const limitRaw = parseId(req.query.limit);
    const limit = Math.min(Math.max(limitRaw ?? 50, 1), 100);
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный чат' });
    }

    let beforeDate = null;
    if (req.query.before != null && req.query.before !== '') {
      beforeDate = new Date(String(req.query.before));
      if (Number.isNaN(beforeDate.getTime())) {
        return res.status(400).json({ message: 'Некорректная дата before' });
      }
    }

    if (!isGod(req)) {
      const member = await assertPrivateChatMember(chatId, userId);
      if (!member) return res.status(403).json({ message: 'Нет доступа к этому чату' });
    }

    const where = { chatId };
    if (beforeDate) {
      where.createdAt = { lt: beforeDate };
    }

    const messages = await prisma.privateMessage.findMany({
      where,
      include: messageInclude,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    if (!isGod(req)) {
      await prisma.privateMessage.updateMany({
        where: { chatId, authorId: { not: userId }, isRead: false },
        data: { isRead: true, readAt: new Date() },
      });
    }

    res.json(messages.reverse());
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при получении сообщений' });
  }
}

/** POST /api/private-chats/:id/messages */
export async function sendPrivateMessage(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    const { text, media, replyToId } = req.body;
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный чат' });
    }

    if (!isGod(req)) {
      const member = await assertPrivateChatMember(chatId, userId);
      if (!member) return res.status(403).json({ message: 'Нет доступа к этому чату' });
    }

    let replyId = replyToId != null ? parseId(replyToId) : null;
    if (replyId != null) {
      const reply = await prisma.privateMessage.findFirst({
        where: { id: replyId, chatId },
      });
      if (!reply) replyId = null;
    }

    const message = await prisma.privateMessage.create({
      data: {
        chatId,
        authorId: userId,
        text: text ?? null,
        media: media ?? undefined,
        replyToId: replyId ?? undefined,
      },
      include: messageInclude,
    });

    await prisma.privateChat.update({
      where: { id: chatId },
      data: { updatedAt: new Date() },
    }).catch(() => {});

    await createAuditLog({
      userId,
      action: 'PRIVATE_MESSAGE_SEND',
      entity: 'PRIVATE_MESSAGE',
      entityId: message.id,
      newValue: { chatId },
      ...getAuditMeta(req),
    });

    emitToPrivateChat(chatId, 'private-message', message);

    res.status(201).json(message);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при отправке сообщения' });
  }
}

/** PUT /api/private-chats/:id/messages/:messageId */
export async function updatePrivateMessage(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const messageId = parseId(req.params.messageId);
    const userId = req.user.id;
    const { text } = req.body;
    if (chatId == null || messageId == null) {
      return res.status(400).json({ message: 'Некорректные параметры' });
    }
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      return res.status(400).json({ message: 'Укажите текст' });
    }

    const msg = await prisma.privateMessage.findFirst({
      where: { id: messageId, chatId },
    });
    if (!msg) {
      return res.status(404).json({ message: 'Сообщение не найдено' });
    }

    if (!isGod(req)) {
      const member = await assertPrivateChatMember(chatId, userId);
      if (!member) return res.status(403).json({ message: 'Нет доступа к этому чату' });
      if (msg.authorId !== userId) {
        return res.status(403).json({ message: 'Можно редактировать только свои сообщения' });
      }
    }

    const updated = await prisma.privateMessage.update({
      where: { id: messageId },
      data: { text: trimmed, isEdited: true, editedAt: new Date() },
      include: messageInclude,
    });

    emitToPrivateChat(chatId, 'private-message-edited', updated);

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при редактировании' });
  }
}

/** DELETE /api/private-chats/:id/messages/:messageId */
export async function deletePrivateMessage(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const messageId = parseId(req.params.messageId);
    const userId = req.user.id;
    if (chatId == null || messageId == null) {
      return res.status(400).json({ message: 'Некорректные параметры' });
    }

    const msg = await prisma.privateMessage.findFirst({
      where: { id: messageId, chatId },
    });
    if (!msg) {
      return res.status(404).json({ message: 'Сообщение не найдено' });
    }

    if (!isGod(req)) {
      const member = await assertPrivateChatMember(chatId, userId);
      if (!member) return res.status(403).json({ message: 'Нет доступа к этому чату' });
      if (msg.authorId !== userId) {
        return res.status(403).json({ message: 'Можно удалять только свои сообщения' });
      }
    }

    await prisma.privateMessage.delete({ where: { id: messageId } });

    emitToPrivateChat(chatId, 'private-message-deleted', { messageId });

    res.json({ message: 'Удалено' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при удалении' });
  }
}

/** POST /api/private-chats/:id/members */
export async function addMemberToPrivateChat(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const newUserId = parseId(req.body?.userId);
    const currentUserId = req.user.id;
    if (chatId == null || newUserId == null) {
      return res.status(400).json({ message: 'Некорректные данные' });
    }

    const chat = await prisma.privateChat.findUnique({
      where: { id: chatId },
      include: { members: true },
    });
    if (!chat) return res.status(404).json({ message: 'Чат не найден' });
    if (chat.type !== 'GROUP') {
      return res.status(400).json({ message: 'Только для групповых чатов' });
    }

    const currentMember = chat.members.find((m) => m.userId === currentUserId);
    const canManage = isGod(req) || currentMember?.role === 'OWNER';
    if (!canManage) {
      return res.status(403).json({ message: 'Только создатель может добавлять участников' });
    }

    const exists = chat.members.some((m) => m.userId === newUserId);
    if (exists) return res.status(400).json({ message: 'Участник уже в чате' });

    await prisma.privateChatMember.create({
      data: { chatId, userId: newUserId, role: 'MEMBER' },
    });

    await createAuditLog({
      userId: currentUserId,
      action: 'PRIVATE_CHAT_ADD_MEMBER',
      entity: 'PRIVATE_CHAT',
      entityId: chatId,
      newValue: { addedUserId: newUserId },
      ...getAuditMeta(req),
    });

    res.json({ message: 'Участник добавлен' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при добавлении участника' });
  }
}

/** DELETE /api/private-chats/:id/members/:userId */
export async function removeMemberFromPrivateChat(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const targetUserId = parseId(req.params.userId);
    const currentUserId = req.user.id;
    if (chatId == null || targetUserId == null) {
      return res.status(400).json({ message: 'Некорректные параметры' });
    }

    const chat = await prisma.privateChat.findUnique({
      where: { id: chatId },
      include: { members: true },
    });
    if (!chat) return res.status(404).json({ message: 'Чат не найден' });

    const currentMember = chat.members.find((m) => m.userId === currentUserId);
    const canManage = isGod(req) || currentMember?.role === 'OWNER';
    if (!canManage) {
      return res.status(403).json({ message: 'Только создатель может удалять участников' });
    }

    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'Нельзя удалить себя через этот метод — используйте выход из чата' });
    }

    await prisma.privateChatMember.delete({
      where: { chatId_userId: { chatId, userId: targetUserId } },
    });

    await createAuditLog({
      userId: currentUserId,
      action: 'PRIVATE_CHAT_REMOVE_MEMBER',
      entity: 'PRIVATE_CHAT',
      entityId: chatId,
      newValue: { removedUserId: targetUserId },
      ...getAuditMeta(req),
    });

    res.json({ message: 'Участник удалён' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Ошибка при удалении участника' });
  }
}

/** DELETE /api/private-chats/:id/leave */
export async function leavePrivateChat(req, res) {
  try {
    const chatId = parseId(req.params.id);
    const userId = req.user.id;
    if (chatId == null) {
      return res.status(400).json({ message: 'Некорректный чат' });
    }

    await prisma.privateChatMember.delete({
      where: { chatId_userId: { chatId, userId } },
    });

    res.json({ message: 'Вы покинули чат' });
  } catch (e) {
    if (e?.code === 'P2025') {
      return res.status(400).json({ message: 'Вы не состоите в этом чате' });
    }
    console.error(e);
    res.status(500).json({ message: 'Ошибка при выходе из чата' });
  }
}
