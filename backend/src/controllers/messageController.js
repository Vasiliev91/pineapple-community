/**
 * Сообщения чата (REST). Пути с префиксом /msg/:id, чтобы не конфликтовать с chatRoomId.
 */
import { prisma } from '../lib/prisma.js';
import { notifyChatMentions } from '../utils/chatMentions.js';
import { emitToChatRoom, getSocketIo } from '../socket/ioRegistry.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

const messageInclude = {
  author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
  reactions: { include: { user: { select: { id: true, name: true } } } },
  poll: { include: { options: { orderBy: { orderIndex: 'asc' } } } },
  replyTo: {
    include: {
      author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
    },
  },
};

async function assertMember(userId, chatRoomId) {
  return prisma.chatMember.findUnique({
    where: { userId_chatRoomId: { userId, chatRoomId } },
  });
}

export async function getMessages(req, res) {
  try {
    const chatRoomId = parseId(req.params.chatRoomId);
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const userId = req.user.id;

    if (chatRoomId == null) {
      return res.status(400).json({ message: 'Некорректный chatRoomId' });
    }

    const member = await assertMember(userId, chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Вы не участник этого чата' });
    }

    let beforeDate = null;
    if (req.query.before) {
      const d = new Date(req.query.before);
      if (!Number.isNaN(d.getTime())) beforeDate = d;
    }

    const messages = await prisma.message.findMany({
      where: {
        chatRoomId,
        ...(beforeDate ? { createdAt: { lt: beforeDate } } : {}),
      },
      include: messageInclude,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json(messages.reverse());
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении сообщений' });
  }
}

export async function sendMessage(req, res) {
  try {
    const chatRoomId = parseId(req.params.chatRoomId);
    const userId = req.user.id;
    const { text, media, replyToId, pollId } = req.body || {};

    if (chatRoomId == null) {
      return res.status(400).json({ message: 'Некорректный chatRoomId' });
    }

    const member = await assertMember(userId, chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Вы не участник этого чата' });
    }

    const room = await prisma.chatRoom.findUnique({
      where: { id: chatRoomId },
      select: { name: true },
    });

    const message = await prisma.message.create({
      data: {
        chatRoomId,
        authorId: userId,
        text: text != null ? String(text) : null,
        media: media ?? undefined,
        replyToId: replyToId != null ? parseId(replyToId) : undefined,
        pollId: pollId != null ? parseId(pollId) : undefined,
      },
      include: messageInclude,
    });

    await prisma.chatRoom.update({
      where: { id: chatRoomId },
      data: { updatedAt: new Date() },
    });

    emitToChatRoom(chatRoomId, 'new-message', message);

    await notifyChatMentions({
      chatRoomId,
      chatRoomName: room?.name ?? 'чат',
      senderId: userId,
      senderName: req.user.name,
      messageId: message.id,
      text: typeof text === 'string' ? text : '',
      io: getSocketIo(),
    });

    res.status(201).json(message);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при отправке сообщения' });
  }
}

export async function updateMessage(req, res) {
  try {
    const messageId = parseId(req.params.messageId);
    const userId = req.user.id;
    const { text } = req.body || {};

    if (messageId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message) {
      return res.status(404).json({ message: 'Сообщение не найдено' });
    }
    if (message.authorId !== userId) {
      return res.status(403).json({ message: 'Вы не автор этого сообщения' });
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { text: text != null ? String(text) : '', isEdited: true, editedAt: new Date() },
      include: messageInclude,
    });

    emitToChatRoom(message.chatRoomId, 'message-edited', updated);

    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при редактировании' });
  }
}

export async function deleteMessage(req, res) {
  try {
    const messageId = parseId(req.params.messageId);
    const userId = req.user.id;

    if (messageId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message) {
      return res.status(404).json({ message: 'Сообщение не найдено' });
    }

    let canDelete = message.authorId === userId;
    if (!canDelete && req.user.role === 'SUPER_ADMIN') canDelete = true;

    if (!canDelete) {
      const chatMember = await prisma.chatMember.findUnique({
        where: { userId_chatRoomId: { userId, chatRoomId: message.chatRoomId } },
      });
      if (chatMember && (chatMember.role === 'OWNER' || chatMember.role === 'MODERATOR')) {
        canDelete = true;
      }
    }

    if (!canDelete) {
      return res.status(403).json({ message: 'У вас нет прав на удаление' });
    }

    const roomId = message.chatRoomId;
    await prisma.message.delete({ where: { id: messageId } });

    emitToChatRoom(roomId, 'message-deleted', messageId);

    res.json({ message: 'Сообщение удалено' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при удалении' });
  }
}

export async function addReaction(req, res) {
  try {
    const messageId = parseId(req.params.messageId);
    const userId = req.user.id;
    const { reaction } = req.body || {};

    if (messageId == null || typeof reaction !== 'string') {
      return res.status(400).json({ message: 'Некорректные данные' });
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message) {
      return res.status(404).json({ message: 'Сообщение не найдено' });
    }

    const member = await assertMember(userId, message.chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Нет доступа к чату' });
    }

    await prisma.messageReaction.upsert({
      where: { messageId_userId_reaction: { messageId, userId, reaction } },
      update: {},
      create: { messageId, userId, reaction },
    });

    const reactions = await prisma.messageReaction.findMany({
      where: { messageId },
      include: { user: { select: { id: true, name: true } } },
    });

    emitToChatRoom(message.chatRoomId, 'reaction-updated', { messageId, reactions });

    res.json(reactions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при добавлении реакции' });
  }
}

export async function removeReaction(req, res) {
  try {
    const messageId = parseId(req.params.messageId);
    const userId = req.user.id;
    const reaction = req.query?.reaction;

    if (messageId == null || typeof reaction !== 'string') {
      return res.status(400).json({ message: 'Некорректные данные' });
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message) {
      return res.status(404).json({ message: 'Сообщение не найдено' });
    }

    await prisma.messageReaction.deleteMany({
      where: { messageId, userId, reaction },
    });

    const reactions = await prisma.messageReaction.findMany({
      where: { messageId },
      include: { user: { select: { id: true, name: true } } },
    });

    emitToChatRoom(message.chatRoomId, 'reaction-updated', { messageId, reactions });

    res.json(reactions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при удалении реакции' });
  }
}
