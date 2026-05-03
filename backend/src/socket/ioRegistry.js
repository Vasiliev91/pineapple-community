/**
 * Глобальная ссылка на Socket.IO — для broadcast из HTTP-контроллеров.
 */
let ioInstance = null;

export function setSocketIo(io) {
  ioInstance = io;
}

export function getSocketIo() {
  return ioInstance;
}

export function emitToChatRoom(chatRoomId, event, payload) {
  const io = ioInstance;
  if (!io) return;
  io.to(`chat-${chatRoomId}`).emit(event, payload);
}

/** Broadcast в комнату Socket.IO для приватного чата (`join-private-chat`). */
export function emitToPrivateChat(privateChatId, event, payload) {
  const io = ioInstance;
  if (!io) return;
  io.to(`private-chat-${privateChatId}`).emit(event, payload);
}
