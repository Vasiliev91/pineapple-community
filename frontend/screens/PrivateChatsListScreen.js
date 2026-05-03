/**
 * Список приватных чатов: разделы «Личные сообщения» и «Группы».
 * В режиме бога сервер отдаёт все активные приватные чаты в системе.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import { useGodMode } from '../context/GodModeProvider';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiGetMyPrivateChats } from '../services/api';

function chatTitle(chat, viewerId) {
  if (chat.type === 'GROUP') return chat.name || 'Группа';
  const others = (chat.members || []).filter((m) => m.userId !== viewerId && m.user?.name);
  if (others.length === 1) return others[0].user.name;
  return chat.name || 'Диалог';
}

function lastPreview(chat) {
  const last = chat.messages?.[0];
  if (!last) return 'Нет сообщений';
  const t = last.text?.trim();
  if (t) return t.slice(0, 72);
  if (last.media) return '📎 Вложение';
  return 'Сообщение';
}

export default function PrivateChatsListScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const { token, user } = useAuth();
  const { isGodMode } = useGodMode();
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const list = await apiGetMyPrivateChats(token);
    setChats(Array.isArray(list) ? list : []);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch {
          if (!cancelled) setChats([]);
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const openRoom = (chat) => {
    const parent = navigation.getParent?.();
    if (parent) {
      parent.navigate('PrivateChatRoom', {
        chatId: chat.id,
        chatSummary: chat,
      });
    }
  };

  const sections = useMemo(() => {
    const direct = chats.filter((c) => c.type === 'DIRECT');
    const groups = chats.filter((c) => c.type === 'GROUP');
    return [
      {
        title: 'Личные сообщения',
        data: direct.length ? direct : [{ __empty: true, key: 'd' }],
        variant: 'direct',
        empty: direct.length === 0,
      },
      {
        title: 'Группы',
        data: groups.length ? groups : [{ __empty: true, key: 'g' }],
        variant: 'group',
        empty: groups.length === 0,
      },
    ];
  }, [chats]);

  if (!token) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Нужна авторизация</Text>
      </View>
    );
  }

  if (loading && chats.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      {isGodMode ? (
        <Text style={styles.godBanner}>Режим бога: отображаются все приватные чаты в системе.</Text>
      ) : null}

      <View style={styles.toolbar}>
        <Button
          title="Новое сообщение"
          variant="secondary"
          onPress={() => navigation.getParent?.()?.navigate('NewPrivateChat')}
          style={styles.toolbarBtn}
        />
        <Button
          title="Создать группу"
          onPress={() => navigation.getParent?.()?.navigate('CreatePrivateGroup')}
          style={styles.toolbarBtn}
        />
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item, i) => (item.__empty ? `empty-${item.key}` : String(item.id))}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({ item, section }) => {
          if (item.__empty && section.empty) {
            return <Text style={styles.emptyHint}>Пока пусто</Text>;
          }
          if (item.__empty) return null;
          return (
            <TouchableOpacity activeOpacity={0.9} onPress={() => openRoom(item)}>
              <Card style={styles.card}>
                <Text style={styles.chatTitle}>{chatTitle(item, user?.id)}</Text>
                <Text style={styles.preview} numberOfLines={1}>
                  {lastPreview(item)}
                </Text>
              </Card>
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={styles.listPad}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  muted: { color: '#94a3b8' },
  godBanner: {
    backgroundColor: '#1e293b',
    color: '#fbbf24',
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontSize: 13,
    textAlign: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  toolbarBtn: { flexGrow: 1, minWidth: 120 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
  },
  listPad: { paddingBottom: 32 },
  card: { marginHorizontal: 16, marginBottom: 10 },
  chatTitle: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  preview: { fontSize: 13, color: '#64748b', marginTop: 6 },
  emptyHint: { marginHorizontal: 16, marginBottom: 8, color: '#94a3b8', fontSize: 14 },
});
