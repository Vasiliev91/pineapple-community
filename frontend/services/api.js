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

export function apiRegister({ email, name, password }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    data: { email, name, password },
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

/** groupId — число или опустите для глобальных новостей */
export function apiGetNews(token, groupId) {
  const q =
    groupId !== undefined && groupId !== null && groupId !== ''
      ? `?groupId=${encodeURIComponent(groupId)}`
      : '';
  return apiFetch(`/api/news${q}`, { method: 'GET' }, token);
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

export function apiGetGroups(token) {
  return apiFetch('/api/groups', { method: 'GET' }, token);
}

/** Группы, в которых состоит пользователь (query userId; на сервере проверяется доступ). */
export function apiGetGroupsForMember(token, userId) {
  return apiFetch(
    `/api/groups/member?userId=${encodeURIComponent(userId)}`,
    { method: 'GET' },
    token,
  );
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
