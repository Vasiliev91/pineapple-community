/**
 * Загрузка анкет без глобального GET /api/profiles:
 * объединяем профили из всех групп, в которых состоит пользователь.
 */
import { apiGetGroupsForMember, apiGetProfilesByGroup } from './api';

/**
 * Возвращает уникальные профили (по id) из групп текущего пользователя.
 * Порядок: по имени пользователя (locale ru).
 *
 * @param {string} token JWT
 * @param {number} userId id пользователя из контекста (должен совпадать с владельцем token)
 */
export async function loadMergedProfilesFromMyGroups(token, userId) {
  const groups = await apiGetGroupsForMember(token, userId);
  const list = Array.isArray(groups) ? groups : [];
  const byProfileId = new Map();

  for (const g of list) {
    if (g?.id == null) continue;
    const profiles = await apiGetProfilesByGroup(token, g.id);
    if (!Array.isArray(profiles)) continue;
    for (const p of profiles) {
      if (p?.id != null && !byProfileId.has(p.id)) {
        byProfileId.set(p.id, p);
      }
    }
  }

  return Array.from(byProfileId.values()).sort((a, b) =>
    (a.user?.name || '').localeCompare(b.user?.name || '', 'ru'),
  );
}
