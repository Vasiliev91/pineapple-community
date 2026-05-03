/**
 * Контекст авторизации: token, user, selectedGroup, isLoading; login / register / logout.
 * Токен и user — в SecureStore; выбранная группа — отдельным ключом (привязка к userId).
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';

import secureStorage from '../services/secureStorage';
import { apiGetMe, apiLogin, apiRegister } from '../services/api';

const TOKEN_KEY = '@community_jwt';
const USER_KEY = '@community_user';
const SELECTED_GROUP_KEY = '@community_selected_group';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [selectedGroup, setSelectedGroupState] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const isAuthenticated = Boolean(token && user);

  const logout = useCallback(async () => {
    try {
      // Image.queryCache в RN возвращает статус кэша по URL, не сбрасывает диск целиком.
      if (typeof Image.queryCache === 'function') {
        await Image.queryCache([]);
      }
    } catch (e) {
      console.log('Cache clear error:', e);
    }

    await secureStorage.clear();
    setToken(null);
    setUser(null);
    setSelectedGroupState(null);
  }, []);

  // Загрузка данных при старте
  useEffect(() => {
    let cancelled = false;

    const loadStoredData = async () => {
      try {
        const storedToken = await secureStorage.getItem(TOKEN_KEY);
        const storedUser = await secureStorage.getItem(USER_KEY);

        const jwt = typeof storedToken === 'string' ? storedToken : null;

        if (jwt && storedUser) {
          if (cancelled) return;
          setToken(jwt);
          setUser(storedUser);

          try {
            const currentUser = await apiGetMe(jwt);
            if (cancelled) return;
            if (currentUser) {
              setUser(currentUser);
              await secureStorage.setItem(USER_KEY, currentUser);
            }
          } catch {
            if (!cancelled) await logout();
            return;
          }
        } else if (jwt && !storedUser) {
          try {
            const currentUser = await apiGetMe(jwt);
            if (cancelled) return;
            setToken(jwt);
            setUser(currentUser);
            await secureStorage.setItem(USER_KEY, currentUser);
          } catch {
            if (!cancelled) await logout();
            return;
          }
        }
      } catch (error) {
        console.error('Load stored data error:', error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadStoredData();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  // Синхронизация выбранной группы после появления user (id из /me может отличаться только форматом)
  useEffect(() => {
    if (!token || !user) {
      setSelectedGroupState(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const storedGroup = await secureStorage.getItem(SELECTED_GROUP_KEY);
        if (cancelled || !storedGroup) return;
        if (
          storedGroup.userId === user.id &&
          Number.isInteger(Number(storedGroup.id))
        ) {
          setSelectedGroupState({
            id: Number(storedGroup.id),
            name: typeof storedGroup.name === 'string' ? storedGroup.name : '',
          });
        } else {
          await secureStorage.removeItem(SELECTED_GROUP_KEY);
        }
      } catch {
        await secureStorage.removeItem(SELECTED_GROUP_KEY);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, user]);

  const login = useCallback(async (email, password) => {
    setIsLoading(true);
    try {
      await secureStorage.removeItem(SELECTED_GROUP_KEY);
      setSelectedGroupState(null);
      const response = await apiLogin(email, password);
      const { token: newToken, user: userData } = response;

      await secureStorage.setItem(TOKEN_KEY, newToken);
      await secureStorage.setItem(USER_KEY, userData);

      setToken(newToken);
      setUser(userData);

      return userData;
    } catch (error) {
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (userData) => {
    setIsLoading(true);
    try {
      return await apiRegister(userData);
    } catch (error) {
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    if (!token) return;
    try {
      const userData = await apiGetMe(token);
      if (userData) {
        setUser(userData);
        await secureStorage.setItem(USER_KEY, userData);
      }
    } catch (error) {
      console.error('Refresh user error:', error);
    }
  }, [token]);

  const setSelectedGroup = useCallback(async (group) => {
    if (!user) return;
    if (group == null) {
      setSelectedGroupState(null);
      await secureStorage.removeItem(SELECTED_GROUP_KEY);
      return;
    }
    const groupWithUserId = { userId: user.id, id: group.id, name: group.name ?? '' };
    setSelectedGroupState({ id: group.id, name: groupWithUserId.name });
    await secureStorage.setItem(SELECTED_GROUP_KEY, groupWithUserId);
  }, [user]);

  const clearSelectedGroup = useCallback(async () => {
    setSelectedGroupState(null);
    await secureStorage.removeItem(SELECTED_GROUP_KEY);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      selectedGroup,
      isLoading,
      isAuthenticated,
      login,
      register,
      logout,
      refreshMe,
      setSelectedGroup,
      clearSelectedGroup,
    }),
    [
      token,
      user,
      selectedGroup,
      isLoading,
      isAuthenticated,
      login,
      register,
      logout,
      refreshMe,
      setSelectedGroup,
      clearSelectedGroup,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return ctx;
}

export default AuthContext;
