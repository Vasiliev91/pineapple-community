/**
 * Подтверждение или отклонение заявки по приглашению (из уведомления).
 */
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { apiConfirmInvite, apiRejectInvite } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function InviteConfirmScreen({ route, navigation }) {
  const inviteId = Number(route.params?.inviteId);
  const userName = route.params?.userName || 'Участник';
  const { token } = useAuth();
  const [loading, setLoading] = useState(false);

  async function handleConfirm() {
    if (!Number.isFinite(inviteId)) {
      Alert.alert('Ошибка', 'Некорректный идентификатор приглашения');
      return;
    }
    setLoading(true);
    try {
      await apiConfirmInvite(token, inviteId);
      Alert.alert('Готово', `Пользователь ${userName} подтверждён`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось подтвердить');
    } finally {
      setLoading(false);
    }
  }

  async function handleReject() {
    if (!Number.isFinite(inviteId)) {
      Alert.alert('Ошибка', 'Некорректный идентификатор приглашения');
      return;
    }
    setLoading(true);
    try {
      await apiRejectInvite(token, inviteId);
      Alert.alert('Готово', `Заявка от ${userName} отклонена`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось отклонить');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Подтверждение приглашения</Text>
        <Text style={styles.message}>
          Пользователь {userName} хочет присоединиться по вашему приглашению.
        </Text>
        <Text style={styles.question}>Вы подтверждаете, что пригласили этого человека?</Text>

        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.button, styles.confirmButton]}
            onPress={handleConfirm}
            disabled={loading}
          >
            <Text style={styles.buttonText}>Подтвердить</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.rejectButton]}
            onPress={handleReject}
            disabled={loading}
          >
            <Text style={styles.buttonText}>Отклонить</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  title: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 16 },
  message: { fontSize: 16, textAlign: 'center', marginBottom: 12, color: '#333' },
  question: { fontSize: 16, fontWeight: 'bold', textAlign: 'center', marginBottom: 24, color: '#526b57' },
  buttonContainer: { flexDirection: 'row', justifyContent: 'space-between' },
  button: { flex: 1, padding: 15, borderRadius: 10, alignItems: 'center', marginHorizontal: 6 },
  confirmButton: { backgroundColor: '#4caf50' },
  rejectButton: { backgroundColor: '#f44336' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});
