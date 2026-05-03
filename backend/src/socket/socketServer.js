/**
 * Socket.IO: JWT из handshake.auth.token, комнаты chat-{id}, события чата в реальном времени.
 */
import { Server } from 'socket.io';
import { prisma } from '../lib/prisma.js';
import * as jwtUtil from '../utils/jwt.js';
import { notifyChatMentions } from '../utils/chatMentions.js';
import { setSocketIo } from './ioRegistry.js';

function corsOriginFromEnv() {
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) return '*';
  const clientUrl = process.env.CLIENT_URL?.trim();
  return clientUrl || false;
}

/**
 * @param {import('http').Server} httpServer
 */
export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOriginFromEnv(),
      credentials: true,
    },
  });

  setSocketIo(io);

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Unauthorized'));
    }
    try {
      const payload = jwtUtil.verifyToken(token);
      const userId = Number(payload.sub);
      if (!Number.isInteger(userId)) {
        return next(new Error('Unauthorized'));
      }
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, role: true, status: true, isGodMode: true },
      });
      if (!user) {
        return next(new Error('Unauthorized'));
      }
      if (user.role === 'GOD' && !user.isGodMode) {
        return next(new Error('Unauthorized'));
      }
      if (user.status !== 'APPROVED' && user.role !== 'GOD') {
        return next(new Error('Unauthorized'));
      }
      socket.user = user;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const u = socket.user;
    if (u.role !== 'GOD') {
      console.log(`🔌 Socket user ${u.id} (${u.name}) connected`);
    }

    socket.on('join-chat', async (chatRoomIdRaw) => {
      const chatRoomId = Number(chatRoomIdRaw);
      if (!Number.isInteger(chatRoomId)) return;
      if (u.role === 'GOD') {
        socket.join(`chat-${chatRoomId}`);
        socket.emit('joined', { chatRoomId, message: 'Подключено к комнате' });
        return;
      }
      const member = await prisma.chatMember.findUnique({
        where: { userId_chatRoomId: { userId: u.id, chatRoomId } },
      });
      if (member) {
        socket.join(`chat-${chatRoomId}`);
        socket.emit('joined', { chatRoomId, message: 'Вы подключены к чату' });
      } else {
        socket.emit('chat-error', { message: 'У вас нет доступа к этому чату' });
      }
    });

    socket.on('leave-chat', (chatRoomIdRaw) => {
      const chatRoomId = Number(chatRoomIdRaw);
      if (!Number.isInteger(chatRoomId)) return;
      socket.leave(`chat-${chatRoomId}`);
      socket.emit('left', { chatRoomId });
    });

    /** Приватные чаты: отдельные комнаты private-chat-{id} */
    socket.on('join-private-chat', async (privateChatIdRaw) => {
      const privateChatId = Number(privateChatIdRaw);
      if (!Number.isInteger(privateChatId)) return;
      if (u.role === 'GOD') {
        socket.join(`private-chat-${privateChatId}`);
        socket.emit('joined-private', { privateChatId, message: 'Подключено к приватному чату' });
        return;
      }
      const member = await prisma.privateChatMember.findUnique({
        where: { chatId_userId: { chatId: privateChatId, userId: u.id } },
      });
      if (member) {
        socket.join(`private-chat-${privateChatId}`);
        socket.emit('joined-private', { privateChatId, message: 'Вы в приватном чате' });
      } else {
        socket.emit('chat-error', { message: 'Нет доступа к приватному чату' });
      }
    });

    socket.on('leave-private-chat', (privateChatIdRaw) => {
      const privateChatId = Number(privateChatIdRaw);
      if (!Number.isInteger(privateChatId)) return;
      socket.leave(`private-chat-${privateChatId}`);
      socket.emit('left-private', { privateChatId });
    });

    socket.on('private-typing', ({ privateChatId, isTyping }) => {
      const id = Number(privateChatId);
      if (!Number.isInteger(id)) return;
      socket.to(`private-chat-${id}`).emit('private-user-typing', {
        userId: u.id,
        name: u.name,
        isTyping: Boolean(isTyping),
      });
    });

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

    socket.on('send-message', async (data) => {
      const chatRoomId = Number(data?.chatRoomId);
      if (!Number.isInteger(chatRoomId)) {
        socket.emit('chat-error', { message: 'Некорректная комната' });
        return;
      }
      const member =
        u.role === 'GOD'
          ? { role: 'MEMBER' }
          : await prisma.chatMember.findUnique({
              where: { userId_chatRoomId: { userId: u.id, chatRoomId } },
            });
      if (!member) {
        socket.emit('chat-error', { message: 'Вы не участник этого чата' });
        return;
      }

      const { text, media, replyToId, pollId } = data;
      try {
        const message = await prisma.message.create({
          data: {
            chatRoomId,
            authorId: u.id,
            text: text ?? null,
            media: media ?? undefined,
            replyToId: replyToId != null ? Number(replyToId) : undefined,
            pollId: pollId != null ? Number(pollId) : undefined,
          },
          include: messageInclude,
        });

        await prisma.chatRoom.update({
          where: { id: chatRoomId },
          data: { updatedAt: new Date() },
        });

        io.to(`chat-${chatRoomId}`).emit('new-message', message);

        const chatRoomName =
          typeof data.chatRoomName === 'string' && data.chatRoomName.trim()
            ? data.chatRoomName.trim()
            : 'чат';
        if (u.role !== 'GOD') {
          await notifyChatMentions({
            chatRoomId,
            chatRoomName,
            senderId: u.id,
            senderName: u.name,
            messageId: message.id,
            text: typeof text === 'string' ? text : '',
            io,
          });
        }
      } catch (error) {
        console.error('send-message:', error);
        socket.emit('chat-error', { message: 'Ошибка при отправке сообщения' });
      }
    });

    socket.on('edit-message', async ({ messageId, text }) => {
      const mid = Number(messageId);
      if (!Number.isInteger(mid)) return;
      try {
        const message = await prisma.message.findUnique({ where: { id: mid } });
        if (!message) {
          socket.emit('chat-error', { message: 'Сообщение не найдено' });
          return;
        }
        if (message.authorId !== u.id && u.role !== 'GOD') {
          socket.emit('chat-error', { message: 'Вы не автор сообщения' });
          return;
        }
        const updated = await prisma.message.update({
          where: { id: mid },
          data: { text: text ?? '', isEdited: true, editedAt: new Date() },
          include: messageInclude,
        });
        io.to(`chat-${updated.chatRoomId}`).emit('message-edited', updated);
      } catch (error) {
        console.error('edit-message:', error);
        socket.emit('chat-error', { message: 'Ошибка при редактировании' });
      }
    });

    socket.on('delete-message', async ({ messageId }) => {
      const mid = Number(messageId);
      if (!Number.isInteger(mid)) return;
      try {
        const message = await prisma.message.findUnique({ where: { id: mid } });
        if (!message) {
          socket.emit('chat-error', { message: 'Сообщение не найдено' });
          return;
        }
        let canDelete = message.authorId === u.id;
        if (!canDelete && (u.role === 'SUPER_ADMIN' || u.role === 'GOD')) canDelete = true;
        if (!canDelete) {
          const member = await prisma.chatMember.findUnique({
            where: { userId_chatRoomId: { userId: u.id, chatRoomId: message.chatRoomId } },
          });
          if (member && (member.role === 'OWNER' || member.role === 'MODERATOR')) {
            canDelete = true;
          }
        }
        if (!canDelete) {
          socket.emit('chat-error', { message: 'У вас нет прав на удаление' });
          return;
        }
        const roomId = message.chatRoomId;
        await prisma.message.delete({ where: { id: mid } });
        io.to(`chat-${roomId}`).emit('message-deleted', mid);
      } catch (error) {
        console.error('delete-message:', error);
        socket.emit('chat-error', { message: 'Ошибка при удалении' });
      }
    });

    socket.on('add-reaction', async ({ messageId, reaction }) => {
      const mid = Number(messageId);
      if (!Number.isInteger(mid) || typeof reaction !== 'string') return;
      try {
        const message = await prisma.message.findUnique({ where: { id: mid } });
        if (!message) return;
        const member =
          u.role === 'GOD'
            ? { role: 'MEMBER' }
            : await prisma.chatMember.findUnique({
                where: { userId_chatRoomId: { userId: u.id, chatRoomId: message.chatRoomId } },
              });
        if (!member) {
          socket.emit('chat-error', { message: 'Нет доступа к чату' });
          return;
        }

        await prisma.messageReaction.upsert({
          where: { messageId_userId_reaction: { messageId: mid, userId: u.id, reaction } },
          update: {},
          create: { messageId: mid, userId: u.id, reaction },
        });

        const reactions = await prisma.messageReaction.findMany({
          where: { messageId: mid },
          include: { user: { select: { id: true, name: true } } },
        });
        io.to(`chat-${message.chatRoomId}`).emit('reaction-updated', { messageId: mid, reactions });
      } catch (error) {
        console.error('add-reaction:', error);
        socket.emit('chat-error', { message: 'Ошибка при добавлении реакции' });
      }
    });

    socket.on('remove-reaction', async ({ messageId, reaction }) => {
      const mid = Number(messageId);
      if (!Number.isInteger(mid) || typeof reaction !== 'string') return;
      try {
        await prisma.messageReaction.delete({
          where: { messageId_userId_reaction: { messageId: mid, userId: u.id, reaction } },
        });
        const message = await prisma.message.findUnique({ where: { id: mid } });
        if (!message) return;
        const reactions = await prisma.messageReaction.findMany({
          where: { messageId: mid },
          include: { user: { select: { id: true, name: true } } },
        });
        io.to(`chat-${message.chatRoomId}`).emit('reaction-updated', { messageId: mid, reactions });
      } catch {
        /* запись могла отсутствовать */
      }
    });

    socket.on('typing', ({ chatRoomId, isTyping }) => {
      if (u.role === 'GOD') return;
      const id = Number(chatRoomId);
      if (!Number.isInteger(id)) return;
      socket.to(`chat-${id}`).emit('user-typing', {
        userId: u.id,
        name: u.name,
        isTyping: Boolean(isTyping),
      });
    });

    socket.on('disconnect', () => {
      if (u.role !== 'GOD') {
        console.log(`🔌 Socket user ${u.id} disconnected`);
      }
    });
  });

  return io;
}
