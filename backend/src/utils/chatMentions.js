/**
 * Упоминания @name в тексте чата → Notification и socket-событие mention.
 */
import { prisma } from '../lib/prisma.js';

/**
 * @param {object} params
 * @param {number} params.chatRoomId
 * @param {string} params.chatRoomName
 * @param {number} params.senderId
 * @param {string} params.senderName
 * @param {number} params.messageId
 * @param {string} params.text
 * @param {import('socket.io').Server | null} params.io
 */
export async function notifyChatMentions({
  chatRoomId,
  chatRoomName,
  senderId,
  senderName,
  messageId,
  text,
  io,
}) {
  if (!text || typeof text !== 'string') return;
  const mentionRegex = /@(\w+)/gu;
  let match;
  const titleRoom =
    typeof chatRoomName === 'string' && chatRoomName.trim() ? chatRoomName.trim() : 'чат';
  while ((match = mentionRegex.exec(text)) !== null) {
    const mentionedName = match[1];
    const mentionedUser = await prisma.user.findFirst({
      where: { name: mentionedName, status: 'APPROVED' },
      select: { id: true },
    });
    if (!mentionedUser || mentionedUser.id === senderId) continue;

    await prisma.notification.create({
      data: {
        userId: mentionedUser.id,
        type: 'CHAT_MESSAGE_MENTION',
        title: 'Вас упомянули в чате',
        body: `${senderName} упомянул вас в чате «${titleRoom}»`,
        chatRoomId,
        messageId,
        data: { chatRoomId, messageId },
      },
    });

    if (io) {
      const sockets = await io.fetchSockets();
      for (const s of sockets) {
        if (s.user?.id === mentionedUser.id) {
          s.emit('mention', {
            from: senderName,
            chatRoomId,
            messageId,
          });
        }
      }
    }
  }
}
