/**
 * Точка входа backend: инициализация Express, CORS, Helmet, лимиты запросов, маршруты API.
 * Переменные окружения: DATABASE_URL, JWT_SECRET, PORT, CLIENT_URL (prod), NODE_ENV.
 */
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import superadminRoutes from './routes/superadmin.js';
import groupsRoutes from './routes/groups.js';
import newsRoutes from './routes/news.js';
import sectionsRoutes from './routes/sections.js';
import profilesRoutes from './routes/profiles.js';
import profileCommentsRoutes from './routes/profileComments.js';
import profileRatingsRoutes from './routes/profileRatings.js';
import rulesRoutes from './routes/rules.js';
import mediaRoutes from './routes/media.js';
import inviteRoutes from './routes/invite.js';
import notificationsRoutes from './routes/notifications.js';
import chatsRoutes from './routes/chats.js';
import messagesRoutes from './routes/messages.js';
import pollsRoutes from './routes/polls.js';
import citiesRoutes from './routes/cities.js';
import eventsRoutes from './routes/events.js';
import auditLogsRoutes from './routes/auditLogs.js';
import privateChatsRoutes from './routes/privateChats.js';
import godModeRoutes from './routes/godMode.js';
import { ensureUploadDirs } from './middlewares/upload.js';
import http from 'http';
import { initSocketServer } from './socket/socketServer.js';

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';

/* ---------- Проверка переменных окружения при старте ---------- */
const requiredEnv = ['DATABASE_URL', 'JWT_SECRET'];
if (isProduction) {
  requiredEnv.push('CLIENT_URL');
}

const missing = requiredEnv.filter((key) => {
  const v = process.env[key];
  return v == null || String(v).trim() === '';
});
if (missing.length > 0) {
  console.error(`❌ Отсутствуют обязательные переменные окружения: ${missing.join(', ')}`);
  process.exit(1);
}

if (isProduction && process.env.JWT_SECRET === 'changeme') {
  console.error('❌ JWT_SECRET не должен быть "changeme" в production!');
  process.exit(1);
}

console.log('✅ Переменные окружения проверены');

ensureUploadDirs();

function getCorsOptions() {
  if (!isProduction) {
    return { origin: '*' };
  }
  const clientUrl = process.env.CLIENT_URL?.trim();
  if (!clientUrl) {
    console.warn('CLIENT_URL не задан — в production CORS origin не настроен');
    return { origin: false };
  }
  return { origin: [clientUrl] };
}

app.use(cors(getCorsOptions()));

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);

app.use(express.json());

/** Общий лимит для API */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Слишком много запросов, попробуйте позже' },
});

/** Лимит на вход (брутфорс): успешные попытки не учитываются */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: 'Слишком много попыток входа, подождите 15 минут' },
});

/** Лимит на регистрацию с одного IP */
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Слишком много регистраций с этого IP' },
});

app.use('/api/auth/login', loginLimiter);
app.use('/api/god-mode/login', loginLimiter);
app.use('/api/auth/register', registerLimiter);
app.use('/api', apiLimiter);

/** Загрузки не раздаём публично — только GET /api/media/:id с авторизацией. */

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/groups', groupsRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/sections', sectionsRoutes);
app.use('/api/profiles', profilesRoutes);
app.use('/api/profiles', profileCommentsRoutes);
app.use('/api/profiles', profileRatingsRoutes);
app.use('/api/rules', rulesRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/invite', inviteRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/chats', chatsRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/polls', pollsRoutes);
app.use('/api/cities', citiesRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/private-chats', privateChatsRoutes);
app.use('/api/god-mode', godModeRoutes);

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'community-backend' });
});

app.use((_req, res) => {
  res.status(404).json({ message: 'Маршрут не найден' });
});

app.use((err, req, res, next) => {
  const ts = new Date().toISOString();
  console.error(`[${ts}] Ошибка:`, err.stack || err);

  if (res.headersSent) {
    return next(err);
  }

  const message = isProduction
    ? 'Внутренняя ошибка сервера'
    : err.message || 'Внутренняя ошибка сервера';

  res.status(500).json({ message });
});

const server = http.createServer(app);
initSocketServer(server);

server.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
  console.log('Socket.IO готов');
});
