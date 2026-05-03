/**
 * Мероприятия в выбранном городе.
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiCancelEventRegistration,
  apiGetEvents,
  apiRegisterForEvent,
} from '../services/api';

function formatRange(start, end) {
  try {
    const s = new Date(start);
    const e = new Date(end);
    return `${s.toLocaleString('ru-RU')} — ${e.toLocaleString('ru-RU')}`;
  } catch {
    return '';
  }
}

export default function EventsScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const { token, user, currentCity } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const params = { upcoming: 'true', limit: 40 };
      if (currentCity?.id) params.cityId = currentCity.id;
      const data = await apiGetEvents(token, params);
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      setItems([]);
      Alert.alert('Ошибка', e.message || 'Не удалось загрузить мероприятия');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, currentCity?.id]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  const register = async (id) => {
    try {
      await apiRegisterForEvent(token, id);
      Alert.alert('Готово', 'Вы зарегистрированы');
      await load();
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    }
  };

  const cancel = async (id) => {
    try {
      await apiCancelEventRegistration(token, id);
      Alert.alert('Готово', 'Регистрация отменена');
      await load();
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    }
  };

  const renderItem = ({ item }) => {
    const joined = (item.participants || []).some((p) => p.userId === user?.id);
    return (
      <Card style={styles.card}>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.meta}>{item.city?.name || ''}</Text>
        <Text style={styles.dates}>{formatRange(item.startDate, item.endDate)}</Text>
        {item.description ? (
          <Text style={styles.desc} numberOfLines={4}>
            {item.description}
          </Text>
        ) : null}
        {item.isOnline && item.onlineLink ? (
          <Text style={styles.link} numberOfLines={1}>
            Онлайн: {item.onlineLink}
          </Text>
        ) : null}
        {!item.isOnline && item.address ? <Text style={styles.addr}>{item.address}</Text> : null}
        <View style={styles.actions}>
          {joined ? (
            <Button title="Отменить запись" variant="secondary" onPress={() => cancel(item.id)} />
          ) : (
            <Button title="Записаться" onPress={() => register(item.id)} />
          )}
        </View>
      </Card>
    );
  };

  if (loading && items.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#2563eb" />
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(x) => String(x.id)}
      renderItem={renderItem}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <Text style={styles.hint}>
          {currentCity ? `Город: ${currentCity.name}` : 'Выберите город в шапке «Главная» для фильтра'}
        </Text>
      }
      ListEmptyComponent={<Text style={styles.empty}>Нет предстоящих мероприятий</Text>}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  list: { padding: 16, paddingBottom: 32 },
  hint: { color: '#64748b', marginBottom: 12, fontSize: 13 },
  empty: { textAlign: 'center', color: '#94a3b8', marginTop: 24 },
  card: { marginBottom: 4 },
  title: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4 },
  dates: { fontSize: 13, color: '#334155', marginTop: 8 },
  desc: { fontSize: 14, color: '#475569', marginTop: 10 },
  link: { fontSize: 13, color: '#2563eb', marginTop: 8 },
  addr: { fontSize: 13, color: '#475569', marginTop: 6 },
  actions: { marginTop: 12 },
});
