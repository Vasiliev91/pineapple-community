/**
 * Выбор пользователя для нового личного диалога или добавление участника в группу.
 * SUPER_ADMIN / GOD: справочник через SuperAdmin API. Остальные: анкеты из общих групп.
 */
import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import { useGodMode } from '../context/GodModeProvider';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiAddPrivateChatMember,
  apiCreateOrGetDirectChat,
  apiSuperAdminUsers,
} from '../services/api';
import { loadMergedProfilesFromMyGroups } from '../services/loadMergedProfilesFromMyGroups';

const ROLES_CONTACT = ['MEMBER', 'MODERATOR', 'SUPER_ADMIN', 'GOD'];

export default function NewPrivateChatScreen({ navigation, route }) {
  useSecureScreen({ disableOnUnmount: false });
  const purpose = route.params?.purpose;
  const addToChatId = route.params?.chatId;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: purpose === 'addMember' ? 'Добавить участника' : 'Новый диалог',
    });
  }, [navigation, purpose]);

  const { token, user } = useAuth();
  const { filterUserRows } = useGodMode();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const adminPicker = user?.role === 'SUPER_ADMIN' || user?.role === 'GOD';

  const load = useCallback(async () => {
    if (!token || !user?.id) {
      setRows([]);
      return;
    }
    if (adminPicker) {
      const data = await apiSuperAdminUsers(token, {
        status: 'APPROVED',
        search: search.trim() || undefined,
      });
      const list = Array.isArray(data) ? data : [];
      const filtered = list.filter((uRow) => ROLES_CONTACT.includes(uRow.role));
      setRows(filterUserRows(filtered, user.id));
      return;
    }
    const profiles = await loadMergedProfilesFromMyGroups(token, user.id);
    const usersFromProfiles = profiles.map((p) => p.user).filter(Boolean);
    const uniq = [];
    const seen = new Set();
    usersFromProfiles.forEach((uRow) => {
      if (!uRow?.id || seen.has(uRow.id)) return;
      seen.add(uRow.id);
      uniq.push(uRow);
    });
    setRows(filterUserRows(uniq, user.id));
  }, [token, user?.id, user?.role, adminPicker, search, filterUserRows]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) Alert.alert('Ошибка', e.message || String(e));
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        String(r.name || '')
          .toLowerCase()
          .includes(q) || String(r.email || '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  async function onPick(targetUser) {
    if (!token) return;
    if (targetUser.id === user.id) {
      Alert.alert('Нельзя', 'Выберите другого пользователя');
      return;
    }
    try {
      if (purpose === 'addMember' && addToChatId) {
        await apiAddPrivateChatMember(token, addToChatId, targetUser.id);
        Alert.alert('Готово', 'Участник добавлен', [{ text: 'OK', onPress: () => navigation.goBack() }]);
        return;
      }
      const chat = await apiCreateOrGetDirectChat(token, targetUser.id);
      navigation.replace('PrivateChatRoom', {
        chatId: chat.id,
        chatSummary: chat,
      });
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  return (
    <View style={styles.flex}>
      <TextInput
        style={styles.search}
        placeholder="Поиск по имени или email…"
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={load}
        returnKeyType="search"
      />
      {adminPicker ? (
        <TouchableOpacity style={styles.refreshHint} onPress={load}>
          <Text style={styles.refreshHintText}>Обновить список</Text>
        </TouchableOpacity>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#2563eb" />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.85} onPress={() => onPick(item)}>
              <Card style={styles.card}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.sub}>{item.email}</Text>
                <Text style={styles.role}>{item.role}</Text>
              </Card>
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Никого не найдено</Text>}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  search: {
    margin: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  refreshHint: { alignSelf: 'flex-start', marginLeft: 16, marginBottom: 8 },
  refreshHintText: { color: '#2563eb', fontWeight: '600', fontSize: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  card: { marginBottom: 10 },
  name: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 14, color: '#64748b', marginTop: 4 },
  role: { fontSize: 12, color: '#94a3b8', marginTop: 6, fontWeight: '600' },
  empty: { textAlign: 'center', color: '#94a3b8', marginTop: 24 },
});
