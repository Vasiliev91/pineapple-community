/**
 * Участники чата и смена ролей (только владелец чата).
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';

import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiGetChatMembers, apiUpdateMemberRole } from '../services/api';

const ROLES = ['MEMBER', 'MODERATOR', 'OWNER'];

export default function ChatMembersScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const route = useRoute();
  const { token, user } = useAuth();
  const chatId = route.params?.chatId;

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [myRole, setMyRole] = useState(null);

  const load = useCallback(async () => {
    if (!token || !chatId) return;
    const rows = await apiGetChatMembers(token, chatId);
    setMembers(rows);
    const self = rows.find((m) => m.userId === user?.id);
    setMyRole(self?.role ?? null);
  }, [token, chatId, user?.id]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) Alert.alert('Ошибка', e.message || 'Не удалось загрузить');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  const cycleRole = async (memberRow) => {
    if (!token || !chatId || myRole !== 'OWNER') return;
    if (memberRow.userId === user?.id) {
      Alert.alert('Нельзя изменить свою роль здесь');
      return;
    }
    const idx = ROLES.indexOf(memberRow.role);
    const next = ROLES[(idx + 1) % ROLES.length];
    try {
      await apiUpdateMemberRole(token, chatId, memberRow.userId, next);
      await load();
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    }
  };

  const renderItem = ({ item }) => {
    const name = item.user?.name || `Пользователь ${item.userId}`;
    const canTapRole = myRole === 'OWNER' && item.userId !== user?.id;
    return (
      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>
              {name}
              {item.userId === user?.id ? ' (вы)' : ''}
            </Text>
          </View>
          <Pressable
            disabled={!canTapRole}
            onPress={() => cycleRole(item)}
            style={[styles.roleBadge, !canTapRole && styles.roleBadgeDisabled]}
          >
            <Text style={styles.roleText}>{item.role}</Text>
          </Pressable>
        </View>
      </Card>
    );
  };

  if (!chatId) {
    return (
      <View style={styles.centered}>
        <Text>Некорректный чат</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#2563eb" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {myRole === 'OWNER' ? (
        <Text style={styles.hint}>Нажмите на роль участника, чтобы сменить её по кругу.</Text>
      ) : (
        <Text style={styles.hint}>Только владелец чата может менять роли.</Text>
      )}
      <FlatList
        data={members}
        keyExtractor={(m) => String(m.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.listPad}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  hint: { marginHorizontal: 16, marginVertical: 12, color: '#64748b', fontSize: 13 },
  listPad: { paddingHorizontal: 16, paddingBottom: 24 },
  card: { marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  roleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#e0e7ff',
    marginLeft: 12,
  },
  roleBadgeDisabled: { opacity: 0.55 },
  roleText: { fontWeight: '700', color: '#3730a3', fontSize: 13 },
});
