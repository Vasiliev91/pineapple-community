/**
 * Контекст режима бога: флаг isGodMode по роли пользователя и фильтрация списков на клиенте.
 * Сервер окончательно решает доступ; здесь только UX (скрыть чужих «богов» в подборках).
 */
import React, { createContext, useCallback, useContext, useMemo } from 'react';

import { useAuth } from './AuthContext';
import { filterUsersHideForeignGods } from '../utils/filterGodUsers';

const GodModeContext = createContext(null);

export function GodModeProvider({ children }) {
  const { user } = useAuth();
  const isGodMode = user?.role === 'GOD';

  const filterUserRows = useCallback(
    (rows, viewerId = user?.id) => filterUsersHideForeignGods(rows, viewerId),
    [user?.id],
  );

  const value = useMemo(
    () => ({
      isGodMode,
      viewerId: user?.id,
      filterUserRows,
    }),
    [isGodMode, user?.id, filterUserRows],
  );

  return <GodModeContext.Provider value={value}>{children}</GodModeContext.Provider>;
}

export function useGodMode() {
  const ctx = useContext(GodModeContext);
  if (!ctx) {
    throw new Error('useGodMode только внутри GodModeProvider');
  }
  return ctx;
}
