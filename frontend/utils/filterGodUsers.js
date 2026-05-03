/**
 * Учётная запись GOD в списках видна только самому себе (остальные пользователи не должны видеть «бога» в подборках).
 */
export function filterUsersHideForeignGods(users, viewerId) {
  if (!Array.isArray(users)) return [];
  const vid = Number(viewerId);
  return users.filter((u) => {
    const role = u.role ?? u.user?.role;
    const id = Number(u.id ?? u.user?.id);
    if (role === 'GOD' && id !== vid) return false;
    return true;
  });
}
