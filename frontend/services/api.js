/**
 * HTTP-клиент к backend (axios).
 */
import axios from 'axios';
import Constants from 'expo-constants';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || 'http://localhost:3000';

const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Универсальный запрос (path относительно baseURL).
 */
export async function apiFetch(path, options = {}, token = null) {
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    const res = await client.request({
      url: path,
      method: options.method || 'GET',
      data: options.data,
      headers,
    });
    return res.data;
  } catch (err) {
    const status = err.response?.status;
    const data = err.response?.data;
    const msg =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data === 'string' ? data : err.message) ||
      'Ошибка сети';
    const error = new Error(msg);
    if (status != null) error.status = status;
    throw error;
  }
}

/** Загрузка аватара: React Native FormData, поле avatar */
export async function apiUploadAvatarForm(token, file) {
  const form = new FormData();
  form.append('avatar', file);
  try {
    const res = await axios.post(`${API_BASE_URL}/api/profiles/me/avatar`, form, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      timeout: 120000,
    });
    return res.data;
  } catch (err) {
    const status = err.response?.status;
    const data = err.response?.data;
    const msg =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data === 'string' ? data : err.message) ||
      'Ошибка загрузки';
    const error = new Error(msg);
    if (status != null) error.status = status;
    throw error;
  }
}

/** Медиа к новости: multipart, поле file (после создания новости). */
export async function apiUploadNewsMedia(token, newsId, file) {
  const form = new FormData();
  form.append('file', file);
  try {
    const res = await axios.post(`${API_BASE_URL}/api/news/${newsId}/media`, form, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      timeout: 120000,
    });
    return res.data;
  } catch (err) {
    const status = err.response?.status;
    const data = err.response?.data;
    const msg =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data === 'string' ? data : err.message) ||
      'Ошибка загрузки';
    const error = new Error(msg);
    if (status != null) error.status = status;
    throw error;
  }
}

export function apiLogin(email, password) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    data: { email, password },
  });
}

export function apiRegister({ email, name, password, inviteCode }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    data: { email, name, password, inviteCode },
  });
}

export function apiGetMe(token) {
  return apiFetch('/api/auth/me', { method: 'GET' }, token);
}

export function apiGetMyProfile(token) {
  return apiFetch('/api/profiles/me', { method: 'GET' }, token);
}

/** Участники одной группы с анкетами (глобального списка GET /api/profiles больше нет — только по группе). */
export function apiGetProfilesByGroup(token, groupId) {
  return apiFetch(`/api/profiles/group/${groupId}`, { method: 'GET' }, token);
}

export function apiPatchMyProfile(token, data) {
  return apiFetch('/api/profiles/me', { method: 'PATCH', data }, token);
}

/** groupId — число; или объект { groupId?, cityId? } для фильтра по городу */
export function apiGetNews(token, groupIdOrOpts) {
  const params = new URLSearchParams();
  if (groupIdOrOpts != null && typeof groupIdOrOpts === 'object' && !Array.isArray(groupIdOrOpts)) {
    const { groupId, cityId } = groupIdOrOpts;
    if (
      groupId !== undefined &&
      groupId !== null &&
      groupId !== '' &&
      String(groupId).toLowerCase() !== 'global'
    ) {
      params.append('groupId', String(groupId));
    }
    if (cityId !== undefined && cityId !== null && cityId !== '') {
      params.append('cityId', String(cityId));
    }
  } else if (
    groupIdOrOpts !== undefined &&
    groupIdOrOpts !== null &&
    groupIdOrOpts !== '' &&
    String(groupIdOrOpts).toLowerCase() !== 'global'
  ) {
    params.append('groupId', String(groupIdOrOpts));
  }
  const qs = params.toString();
  return apiFetch(`/api/news${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export function apiCreateNews(token, data) {
  return apiFetch('/api/news', { method: 'POST', data }, token);
}

export function apiGetNewsById(token, newsId) {
  return apiFetch(`/api/news/${newsId}`, { method: 'GET' }, token);
}

export function apiUpdateNews(token, newsId, data) {
  return apiFetch(`/api/news/${newsId}`, { method: 'PUT', data }, token);
}

export function apiDeleteNews(token, newsId) {
  return apiFetch(`/api/news/${newsId}`, { method: 'DELETE' }, token);
}

export function apiGetGroups(token, opts = {}) {
  const q = new URLSearchParams();
  if (opts.cityId !== undefined && opts.cityId !== null && opts.cityId !== '') {
    q.append('cityId', String(opts.cityId));
  }
  const qs = q.toString();
  return apiFetch(`/api/groups${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

/** Группы пользователя; opts.cityId — фильтр по выбранному городу (+ группы без города). */
export function apiGetGroupsForMember(token, userId, opts = {}) {
  let url = `/api/groups/member?userId=${encodeURIComponent(userId)}`;
  if (opts.cityId !== undefined && opts.cityId !== null && opts.cityId !== '') {
    url += `&cityId=${encodeURIComponent(opts.cityId)}`;
  }
  return apiFetch(url, { method: 'GET' }, token);
}

export function apiGetGroupPermissions(token, groupId) {
  return apiFetch(`/api/groups/${groupId}/permissions`, { method: 'GET' }, token);
}

export function apiCreateGroup(token, data) {
  return apiFetch('/api/groups', { method: 'POST', data }, token);
}

export function apiPatchGroup(token, id, data) {
  return apiFetch(`/api/groups/${id}`, { method: 'PATCH', data }, token);
}

export function apiDeleteGroup(token, id) {
  return apiFetch(`/api/groups/${id}`, { method: 'DELETE' }, token);
}

export function apiGetGroup(token, id) {
  return apiFetch(`/api/groups/${id}`, { method: 'GET' }, token);
}

export function apiAddGroupMember(token, groupId, userId) {
  return apiFetch(`/api/groups/${groupId}/members`, { method: 'POST', data: { userId } }, token);
}

export function apiRemoveGroupMember(token, groupId, userId) {
  return apiFetch(`/api/groups/${groupId}/members/${userId}`, { method: 'DELETE' }, token);
}

export function apiPatchGroupMemberRole(token, groupId, userId, data) {
  return apiFetch(`/api/groups/${groupId}/members/${userId}/role`, { method: 'PATCH', data }, token);
}

export function apiGetSectionsByGroup(token, groupId) {
  return apiFetch(`/api/sections/group/${groupId}`, { method: 'GET' }, token);
}

export function apiGetSection(token, sectionId) {
  return apiFetch(`/api/sections/${sectionId}`, { method: 'GET' }, token);
}

export function apiCreateSection(token, groupId, data) {
  return apiFetch(`/api/sections/group/${groupId}`, { method: 'POST', data }, token);
}

export function apiUpdateSection(token, sectionId, data) {
  return apiFetch(`/api/sections/${sectionId}`, { method: 'PUT', data }, token);
}

/** body: { orders: [{ id, orderIndex }, ...] } — ответ: массив разделов группы */
export function apiReorderSections(token, groupId, data) {
  return apiFetch(`/api/sections/group/${groupId}/reorder`, { method: 'PUT', data }, token);
}

export function apiDeleteSection(token, sectionId) {
  return apiFetch(`/api/sections/${sectionId}`, { method: 'DELETE' }, token);
}

export function apiGetRules(token) {
  return apiFetch('/api/rules', { method: 'GET' }, token);
}

export function apiPutRules(token, data) {
  return apiFetch('/api/rules', { method: 'PUT', data }, token);
}

export function apiGetPendingUsers(token) {
  return apiFetch('/api/admin/pending-users', { method: 'GET' }, token);
}

export function apiProcessApplication(token, userId, action) {
  return apiFetch(
    '/api/admin/approve',
    {
      method: 'POST',
      data: { userId, action },
    },
    token,
  );
}

/** SuperAdmin: query role, status, search */
export function apiSuperAdminUsers(token, params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
  });
  const qs = q.toString();
  return apiFetch(`/api/superadmin/users${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export function apiSuperAdminGetUser(token, userId) {
  return apiFetch(`/api/superadmin/users/${userId}`, { method: 'GET' }, token);
}

export function apiSuperAdminCreateUser(token, data) {
  return apiFetch('/api/superadmin/users', { method: 'POST', data }, token);
}

export function apiSuperAdminBanned(token) {
  return apiFetch('/api/superadmin/users/banned', { method: 'GET' }, token);
}

export function apiSuperAdminPatchRole(token, userId, newRole) {
  return apiFetch(`/api/superadmin/users/${userId}/role`, { method: 'PATCH', data: { newRole } }, token);
}

export function apiSuperAdminDeleteUser(token, userId) {
  return apiFetch(`/api/superadmin/users/${userId}`, { method: 'DELETE' }, token);
}

export function apiSuperAdminBan(token, userId, payload) {
  return apiFetch(`/api/superadmin/users/${userId}/ban`, { method: 'POST', data: payload }, token);
}

export function apiSuperAdminUnban(token, userId) {
  return apiFetch(`/api/superadmin/users/${userId}/unban`, { method: 'POST' }, token);
}

/** Только SUPER_ADMIN (не GOD): список модераторов */
export function apiSuperAdminModerators(token) {
  return apiFetch('/api/superadmin/moderators', { method: 'GET' }, token);
}

/** Создание модератора */
export function apiSuperAdminCreateModerator(token, data) {
  return apiFetch('/api/superadmin/moderators', { method: 'POST', data }, token);
}

/** Удаление модератора */
export function apiSuperAdminDeleteModerator(token, id) {
  return apiFetch(`/api/superadmin/moderators/${id}`, { method: 'DELETE' }, token);
}

/** Рефералы и приглашения */
export function apiGetMyInviteCode(token) {
  return apiFetch('/api/invite/my-code', { method: 'GET' }, token);
}

export function apiGetMyInvites(token) {
  return apiFetch('/api/invite/my-invites', { method: 'GET' }, token);
}

export function apiConfirmInvite(token, inviteId) {
  return apiFetch(`/api/invite/confirm/${inviteId}`, { method: 'POST' }, token);
}

export function apiRejectInvite(token, inviteId) {
  return apiFetch(`/api/invite/reject/${inviteId}`, { method: 'POST' }, token);
}

/** Уведомления в приложении */
export function apiGetNotifications(token) {
  return apiFetch('/api/notifications', { method: 'GET' }, token);
}

export function apiGetUnreadNotificationCount(token) {
  return apiFetch('/api/notifications/unread-count', { method: 'GET' }, token);
}

export function apiMarkNotificationRead(token, id) {
  return apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }, token);
}

export function apiMarkAllNotificationsRead(token) {
  return apiFetch('/api/notifications/mark-all-read', { method: 'POST' }, token);
}

/** Список чатов; cityId — фильтр по городу (+ чаты без города). */
export function apiGetAllChats(token, cityId) {
  let url = '/api/chats';
  if (cityId !== undefined && cityId !== null && cityId !== '') {
    url += `?cityId=${encodeURIComponent(cityId)}`;
  }
  return apiFetch(url, { method: 'GET' }, token);
}

export function apiCreateChat(token, data) {
  return apiFetch('/api/chats', { method: 'POST', data }, token);
}

export function apiGetChatById(token, id) {
  return apiFetch(`/api/chats/${id}`, { method: 'GET' }, token);
}

export function apiJoinChat(token, id, password) {
  return apiFetch(`/api/chats/${id}/join`, { method: 'POST', data: { password } }, token);
}

export function apiLeaveChat(token, id) {
  return apiFetch(`/api/chats/${id}/leave`, { method: 'POST' }, token);
}

export function apiGetChatMembers(token, id) {
  return apiFetch(`/api/chats/${id}/members`, { method: 'GET' }, token);
}

export function apiUpdateMemberRole(token, chatId, userId, role) {
  return apiFetch(`/api/chats/${chatId}/members/${userId}/role`, {
    method: 'PATCH',
    data: { role },
  }, token);
}

/** Сообщения (пути без конфликта id комнаты и id сообщения) */
export function apiGetMessages(token, chatRoomId, limit = 50, before = null) {
  let url = `/api/messages/chat/${chatRoomId}?limit=${limit}`;
  if (before) url += `&before=${encodeURIComponent(before)}`;
  return apiFetch(url, { method: 'GET' }, token);
}

export function apiSendMessage(token, chatRoomId, data) {
  return apiFetch(`/api/messages/chat/${chatRoomId}`, { method: 'POST', data }, token);
}

export function apiUpdateMessage(token, messageId, data) {
  return apiFetch(`/api/messages/msg/${messageId}`, { method: 'PUT', data }, token);
}

export function apiDeleteMessage(token, messageId) {
  return apiFetch(`/api/messages/msg/${messageId}`, { method: 'DELETE' }, token);
}

export function apiAddReaction(token, messageId, reaction) {
  return apiFetch(`/api/messages/msg/${messageId}/reactions`, {
    method: 'POST',
    data: { reaction },
  }, token);
}

export function apiRemoveReaction(token, messageId, reaction) {
  const q = `?reaction=${encodeURIComponent(reaction)}`;
  return apiFetch(`/api/messages/msg/${messageId}/reactions${q}`, { method: 'DELETE' }, token);
}

/** Опросы */
export function apiCreatePoll(token, data) {
  return apiFetch('/api/polls', { method: 'POST', data }, token);
}

export function apiGetPoll(token, id) {
  return apiFetch(`/api/polls/${id}`, { method: 'GET' }, token);
}

export function apiVote(token, pollId, data) {
  return apiFetch(`/api/polls/${pollId}/vote`, { method: 'POST', data }, token);
}

export function apiGetPollResults(token, id) {
  return apiFetch(`/api/polls/${id}/results`, { method: 'GET' }, token);
}

export function apiClosePoll(token, id) {
  return apiFetch(`/api/polls/${id}/close`, { method: 'PATCH' }, token);
}

/** Города */
export function apiGetAllCities(token) {
  return apiFetch('/api/cities', { method: 'GET' }, token);
}

export function apiGetCityBySlug(token, slug) {
  return apiFetch(`/api/cities/${encodeURIComponent(slug)}`, { method: 'GET' }, token);
}

export function apiGetCityById(token, id) {
  return apiFetch(`/api/cities/id/${encodeURIComponent(id)}`, { method: 'GET' }, token);
}

export function apiCreateCity(token, data) {
  return apiFetch('/api/cities', { method: 'POST', data }, token);
}

export function apiUpdateCity(token, id, data) {
  return apiFetch(`/api/cities/${id}`, { method: 'PATCH', data }, token);
}

export function apiDeleteCity(token, id) {
  return apiFetch(`/api/cities/${id}`, { method: 'DELETE' }, token);
}

export function apiSwitchCity(token, cityId) {
  return apiFetch('/api/cities/switch', { method: 'POST', data: { cityId } }, token);
}

/** Мероприятия */
export function apiGetEvents(token, params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
  });
  const qs = q.toString();
  return apiFetch(`/api/events${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export function apiGetEventById(token, id) {
  return apiFetch(`/api/events/${id}`, { method: 'GET' }, token);
}

export function apiCreateEvent(token, data) {
  return apiFetch('/api/events', { method: 'POST', data }, token);
}

export function apiUpdateEvent(token, id, data) {
  return apiFetch(`/api/events/${id}`, { method: 'PUT', data }, token);
}

export function apiDeleteEvent(token, id) {
  return apiFetch(`/api/events/${id}`, { method: 'DELETE' }, token);
}

export function apiRegisterForEvent(token, id) {
  return apiFetch(`/api/events/${id}/register`, { method: 'POST' }, token);
}

export function apiCancelEventRegistration(token, id) {
  return apiFetch(`/api/events/${id}/cancel`, { method: 'DELETE' }, token);
}

/** Журнал аудита (SUPER_ADMIN) */
export function apiGetAuditLogs(token, params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
  });
  const qs = q.toString();
  return apiFetch(`/api/audit-logs${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export function apiGetAuditStats(token) {
  return apiFetch('/api/audit-logs/stats', { method: 'GET' }, token);
}

/** Приватные чаты (REST); тело запросов через `data` (axios). */
export function apiGetMyPrivateChats(token) {
  return apiFetch('/api/private-chats/my', { method: 'GET' }, token);
}

export function apiCreateOrGetDirectChat(token, userId) {
  return apiFetch(`/api/private-chats/direct/${encodeURIComponent(userId)}`, { method: 'POST' }, token);
}

export function apiCreateGroupChat(token, data) {
  return apiFetch('/api/private-chats/group', { method: 'POST', data }, token);
}

export function apiGetPrivateMessages(token, chatId, limit = 50, before = null) {
  let url = `/api/private-chats/${encodeURIComponent(chatId)}/messages?limit=${limit}`;
  if (before) url += `&before=${encodeURIComponent(before)}`;
  return apiFetch(url, { method: 'GET' }, token);
}

export function apiSendPrivateMessage(token, chatId, data) {
  return apiFetch(`/api/private-chats/${encodeURIComponent(chatId)}/messages`, { method: 'POST', data }, token);
}

export function apiUpdatePrivateMessage(token, chatId, messageId, data) {
  return apiFetch(
    `/api/private-chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
    { method: 'PUT', data },
    token,
  );
}

export function apiDeletePrivateMessage(token, chatId, messageId) {
  return apiFetch(
    `/api/private-chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' },
    token,
  );
}

export function apiAddPrivateChatMember(token, chatId, userId) {
  return apiFetch(`/api/private-chats/${encodeURIComponent(chatId)}/members`, {
    method: 'POST',
    data: { userId },
  }, token);
}

export function apiRemovePrivateChatMember(token, chatId, userId) {
  return apiFetch(
    `/api/private-chats/${encodeURIComponent(chatId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
    token,
  );
}

/** На сервере выход — DELETE (не POST). */
export function apiLeavePrivateChat(token, chatId) {
  return apiFetch(`/api/private-chats/${encodeURIComponent(chatId)}/leave`, { method: 'DELETE' }, token);
}

/** Режим бога: отдельный логин без Bearer. */
export function apiGodModeLogin(login, password) {
  return apiFetch('/api/god-mode/login', {
    method: 'POST',
    data: { login, password },
  });
}

export function apiCheckGodMode(token) {
  return apiFetch('/api/god-mode/check', { method: 'GET' }, token);
}

/** Комментарии к анкете (неанонимные). profileId — id записи Profile. */
export function apiGetProfileComments(token, profileId, limit = 20, before = null) {
  let url = `/api/profiles/${encodeURIComponent(profileId)}/comments?limit=${limit}`;
  if (before) url += `&before=${encodeURIComponent(before)}`;
  return apiFetch(url, { method: 'GET' }, token);
}

export function apiAddProfileComment(token, profileId, content) {
  return apiFetch(`/api/profiles/${encodeURIComponent(profileId)}/comments`, {
    method: 'POST',
    data: { content },
  }, token);
}

export function apiUpdateProfileComment(token, commentId, content) {
  return apiFetch(`/api/profiles/comments/${encodeURIComponent(commentId)}`, {
    method: 'PUT',
    data: { content },
  }, token);
}

export function apiDeleteProfileComment(token, commentId) {
  return apiFetch(`/api/profiles/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }, token);
}

export function apiAddCommentReply(token, commentId, content) {
  return apiFetch(`/api/profiles/comments/${encodeURIComponent(commentId)}/replies`, {
    method: 'POST',
    data: { content },
  }, token);
}

/** Анонимный рейтинг профиля; ownerUserId — User.id владельца анкеты. */
export function apiGetProfileRating(token, ownerUserId) {
  return apiFetch(`/api/profiles/${encodeURIComponent(ownerUserId)}/rating`, { method: 'GET' }, token);
}

export function apiRateProfile(token, ownerUserId, score) {
  return apiFetch(`/api/profiles/${encodeURIComponent(ownerUserId)}/rate`, {
    method: 'POST',
    data: { score },
  }, token);
}

/** Анонимная полезность комментария (HELPFUL | UNHELPFUL). */
export function apiRateComment(token, commentId, type) {
  return apiFetch(`/api/profiles/comments/${encodeURIComponent(commentId)}/rate`, {
    method: 'POST',
    data: { type },
  }, token);
}

export function apiRemoveCommentRating(token, commentId) {
  return apiFetch(`/api/profiles/comments/${encodeURIComponent(commentId)}/rate`, { method: 'DELETE' }, token);
}
