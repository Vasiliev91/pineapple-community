/**
 * Socket.IO: один клиент на сессию; JWT передаётся в handshake.auth.token.
 */
import { io } from 'socket.io-client';

import { API_BASE_URL } from './api';

let socket = null;

function socketUrl() {
  return String(API_BASE_URL || '').replace(/\/$/, '');
}

/**
 * Переподключает сокет с новым токеном (вызывать после входа).
 */
export function connectSocket(token) {
  if (!token) {
    disconnectSocket();
    return null;
  }
  disconnectSocket();
  socket = io(socketUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });
  socket.on('connect', () => {
    console.log('Socket.IO connected');
  });
  socket.on('disconnect', (reason) => {
    console.log('Socket.IO disconnected', reason);
  });
  socket.on('chat-error', (payload) => {
    console.warn('Socket chat-error:', payload);
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
