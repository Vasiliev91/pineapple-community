/**
 * Создание приватной группы: название и список участников с множественным выбором.
 */
import React, { useCallback, useState } from 'react';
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
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import { useGodMode } from '../context/GodModeProvider';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiCreateGroupChat, apiSuperAdminUsers } from '../services/api';
import { loadMergedProfilesFromMyGroups } from '../services/loadMergedProfilesFromMyGroups';

const ROLES_CONTACT = ['MEMBER', 'MODERATOR', 'SUPER_ADMIN', 'GOD'];

export default function CreatePrivateGroupScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const { token, user } = useAuth();
  const { filterUserRows } = useGodMode();
  const [name, setName] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [picked, setPicked] = useState({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const adminPicker = user?.role === 'SUPER_ADMIN' || user?.role === 'GOD';

  const load = useCallback(async () => {
    if (!token || !user?.id) return;
    if (adminPicker) {
      const data = await apiSuperAdminUsers(token, { status: 'APPROVED' });
      const list = Array.isArray(data) ? data : [];
      const filtered = list.filter((uRow) => ROLES_CONTACT.includes(uRow.role) && uRow.id !== user.id);
      setCandidates(filterUserRows(filtered, user.id));
      return;
    }
    const profiles = await loadMergedProfilesFromMyGroups(token, user.id);
    const usersFromProfiles = profiles.map((p) => p.user).filter(Boolean);
    const uniq = [];
    const seen = new Set();
    usersFromProfiles.forEach((uRow) => {
      if (!uRow?.id || uRow.id === user.id || seen.has(uRow.id)) return;
      seen.add(uRow.id);
      uniq.push(uRow);
    });
    setCandidates(filterUserRows(uniq, user.id));
  }, [token, user?.id, user?.role, adminPicker, filterUserRows]);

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

  function toggle(userRow) {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[userRow.id]) delete next[userRow.id];
      else next[userRow.id] = userRow;
      return next;
    });
  }

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Название', 'Введите название группы');
      return;
    }
    const memberIds = Object.keys(picked).map((k) => Number(k));
    setCreating(true);
    try {
      const chat = await apiCreateGroupChat(token, { name: trimmed, memberIds });
      navigation.replace('PrivateChatRoom', {
        chatId: chat.id,
        chatSummary: chat,
      });
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setCreating(false);
    }
  }

  return (
    <View style={styles.flex}>
      <Text style={styles.label}>Название группы</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Например: Команда проекта" />

      <Text style={styles.section}>Участники</Text>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          data={candidates}
          keyExtractor={(item) => String(item.id)}
          extraData={picked}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const on = !!picked[item.id];
            return (
              <TouchableOpacity activeOpacity={0.85} onPress={() => toggle(item)}>
                <Card style={[styles.card, on && styles.cardOn]}>
                  <Text style={styles.cardTitle}>{on ? '☑ ' : '☐ '}{item.name}</Text>
                  <Text style={styles.cardSub}>{item.email}</Text>
                </Card>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <View style={styles.footer}>
        <Button
          title={creating ? 'Создание…' : 'Создать'}
          onPress={submit}
          disabled={creating}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc', padding: 16 },
  center: { flex: 1, justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    backgroundColor: '#fff',
    marginBottom: 16,
  },
  section: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  list: { paddingBottom: 120 },
  card: { marginBottom: 10 },
  cardOn: { borderWidth: 2, borderColor: '#2563eb' },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  cardSub: { fontSize: 13, color: '#64748b', marginTop: 4 },
  footer: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: '#f8fafc',
    paddingTop: 8,
  },
});
