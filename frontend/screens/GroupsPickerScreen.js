/**
 * Таб «Группы»: список групп пользователя и быстрый выбор активной для ленты на «Главной».
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiGetGroupsForMember } from '../services/api';

export default function GroupsPickerScreen({ navigation }) {
  useSecureScreen({ disableOnUnmount: false });
  const { token, user, selectedGroup, setSelectedGroup, currentCity } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token || !user?.id) {
      setGroups([]);
      return;
    }
    setLoading(true);
    try {
      const list = await apiGetGroupsForMember(token, user.id, { cityId: currentCity?.id });
      setGroups(Array.isArray(list) ? list : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось загрузить группы');
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, [token, user?.id, currentCity?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function pick(g) {
    await setSelectedGroup({ id: g.id, name: g.name });
    Alert.alert('Группа выбрана', `${g.name}\nОткройте вкладку «Лента», чтобы видеть новости группы.`, [
      { text: 'OK', onPress: () => navigation.navigate('HomeTab') },
    ]);
  }

  if (loading && groups.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#2563eb" />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <Text style={styles.hint}>
        Выберите группу — контент на вкладке «Лента» будет отфильтрован по ней и городу.
      </Text>
      <FlatList
        data={groups}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshing={loading}
        onRefresh={load}
        ListEmptyComponent={<Text style={styles.muted}>Вы пока не состоите ни в одной группе.</Text>}
        renderItem={({ item }) => {
          const active = selectedGroup?.id === item.id;
          return (
            <TouchableOpacity activeOpacity={0.85} onPress={() => pick(item)}>
              <Card style={[styles.card, active && styles.cardActive]}>
                <Text style={styles.title}>{item.name}</Text>
                {item.description ? (
                  <Text style={styles.sub} numberOfLines={2}>
                    {item.description}
                  </Text>
                ) : null}
                <Text style={styles.badge}>{active ? 'Текущая' : 'Нажмите, чтобы выбрать'}</Text>
              </Card>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  hint: { padding: 16, fontSize: 14, color: '#475569', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  list: { padding: 16, paddingBottom: 32 },
  card: { marginBottom: 12 },
  cardActive: { borderWidth: 2, borderColor: '#2563eb' },
  title: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 14, color: '#64748b', marginTop: 6 },
  badge: { fontSize: 12, color: '#2563eb', marginTop: 10, fontWeight: '600' },
  muted: { textAlign: 'center', color: '#94a3b8', marginTop: 24 },
});
