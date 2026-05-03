/**
 * Список уведомлений (приглашения, статусы заявок).
 */
import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import {
  apiGetNotifications,
  apiMarkAllNotificationsRead,
  apiMarkNotificationRead,
} from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function NotificationScreen({ navigation }) {
  const { token } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    const data = await apiGetNotifications(token);
    setNotifications(Array.isArray(data) ? data : []);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await loadNotifications();
        } catch {
          if (!cancelled) Alert.alert('Ошибка', 'Не удалось загрузить уведомления');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [loadNotifications]),
  );

  async function onRefresh() {
    setRefreshing(true);
    try {
      await loadNotifications();
    } catch {
      Alert.alert('Ошибка', 'Не удалось обновить');
    } finally {
      setRefreshing(false);
    }
  }

  async function handlePress(item) {
    if (!item.isRead) {
      try {
        await apiMarkNotificationRead(token, item.id);
        setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      } catch {
        /* игнорируем — список можно обновить вручную */
      }
    }

    if (item.type === 'INVITE_CONFIRMATION_REQUEST' && item.data) {
      const rawId = item.data.inviteId ?? item.data.invite_id;
      const inviteId = Number(rawId);
      const userName = item.data.name || 'Участник';
      if (Number.isFinite(inviteId)) {
        navigation.navigate('InviteConfirmScreen', { inviteId, userName });
      } else {
        Alert.alert('Уведомление', 'Не удалось открыть экран подтверждения (нет inviteId)');
      }
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiMarkAllNotificationsRead(token);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      Alert.alert('Готово', 'Все уведомления отмечены прочитанными');
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  function getIcon(type) {
    switch (type) {
      case 'INVITE_CONFIRMATION_REQUEST':
        return '📩';
      case 'INVITE_CONFIRMED':
        return '✅';
      case 'INVITE_REJECTED':
        return '❌';
      case 'WELCOME':
        return '🎉';
      default:
        return '📢';
    }
  }

  function renderItem({ item }) {
    return (
      <TouchableOpacity
        style={[styles.notificationItem, !item.isRead && styles.unread]}
        onPress={() => handlePress(item)}
      >
        <View style={styles.iconContainer}>
          <Text style={styles.icon}>{getIcon(item.type)}</Text>
        </View>
        <View style={styles.content}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.body}>{item.body}</Text>
          <Text style={styles.date}>
            {item.createdAt ? new Date(item.createdAt).toLocaleString('ru-RU') : ''}
          </Text>
        </View>
        {!item.isRead ? <View style={styles.unreadDot} /> : null}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      {notifications.length > 0 ? (
        <TouchableOpacity style={styles.markAllButton} onPress={handleMarkAllRead}>
          <Text style={styles.markAllText}>Прочитать всё</Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        data={notifications}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing || loading} onRefresh={onRefresh} />}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>У вас нет уведомлений</Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  markAllButton: { alignItems: 'flex-end', padding: 12 },
  markAllText: { color: '#526b57', fontSize: 14, fontWeight: '600' },
  notificationItem: { flexDirection: 'row', backgroundColor: '#fff', padding: 16, marginBottom: 1 },
  unread: { backgroundColor: '#e8f0fe' },
  iconContainer: { width: 40, justifyContent: 'center', alignItems: 'center' },
  icon: { fontSize: 22 },
  content: { flex: 1, marginLeft: 12 },
  title: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  body: { fontSize: 14, color: '#666', marginTop: 4 },
  date: { fontSize: 12, color: '#999', marginTop: 8 },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#526b57',
    alignSelf: 'center',
    marginLeft: 4,
  },
  emptyContainer: { paddingTop: 64, alignItems: 'center' },
  emptyText: { fontSize: 16, color: '#999' },
});
