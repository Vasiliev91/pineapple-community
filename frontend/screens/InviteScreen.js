/**
 * Личный код приглашения и список заявок по нему (ожидание / подтверждение пригласившим).
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from '@react-navigation/native';

import {
  apiConfirmInvite,
  apiGetMyInviteCode,
  apiGetMyInvites,
  apiRejectInvite,
} from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function InviteScreen() {
  const { token } = useAuth();
  const [inviteCode, setInviteCode] = useState('');
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    const [codeRes, invitesRes] = await Promise.all([
      apiGetMyInviteCode(token),
      apiGetMyInvites(token),
    ]);
    setInviteCode(codeRes.inviteCode || '');
    setInvites(Array.isArray(invitesRes) ? invitesRes : []);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await loadData();
        } catch {
          if (!cancelled) Alert.alert('Ошибка', 'Не удалось загрузить данные');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [loadData]),
  );

  async function onRefresh() {
    setRefreshing(true);
    try {
      await loadData();
    } catch {
      Alert.alert('Ошибка', 'Не удалось обновить');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleShare() {
    if (!inviteCode) return;
    try {
      await Share.share({
        message: `Присоединяйся к сообществу Pineapple по моему коду: ${inviteCode}`,
        title: 'Поделиться приглашением',
      });
    } catch (e) {
      console.log('Share error:', e);
    }
  }

  async function handleCopy() {
    if (!inviteCode) return;
    await Clipboard.setStringAsync(inviteCode);
    Alert.alert('Готово', 'Код скопирован в буфер обмена');
  }

  function getStatusText(status) {
    switch (status) {
      case 'PENDING':
        return 'Ожидает подтверждения';
      case 'CONFIRMED':
        return 'Подтверждён';
      case 'REJECTED':
        return 'Отклонён';
      case 'EXPIRED':
        return 'Истёк срок';
      default:
        return status;
    }
  }

  function getStatusColor(status) {
    switch (status) {
      case 'PENDING':
        return '#ff9800';
      case 'CONFIRMED':
        return '#4caf50';
      case 'REJECTED':
        return '#f44336';
      case 'EXPIRED':
        return '#607d8b';
      default:
        return '#666';
    }
  }

  async function onConfirmInvite(inviteRow) {
    setBusyId(inviteRow.id);
    try {
      await apiConfirmInvite(token, inviteRow.id);
      Alert.alert('Готово', `${inviteRow.newUser?.name || 'Пользователь'} подтверждён`);
      await loadData();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setBusyId(null);
    }
  }

  async function onRejectInvite(inviteRow) {
    setBusyId(inviteRow.id);
    try {
      await apiRejectInvite(token, inviteRow.id);
      Alert.alert('Готово', 'Заявка отклонена');
      await loadData();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setBusyId(null);
    }
  }

  const confirmedCount = invites.filter((i) => i.status === 'CONFIRMED').length;

  if (loading && !refreshing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#526b57" />
        <Text style={styles.muted}>Загрузка…</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Твой код приглашения</Text>
        <View style={styles.codeContainer}>
          <Text style={styles.code}>{inviteCode || '—'}</Text>
          <TouchableOpacity style={styles.copyButton} onPress={handleCopy}>
            <Text style={styles.copyButtonText}>Копировать</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
          <Text style={styles.shareButtonText}>Поделиться</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Статистика</Text>
        <Text style={styles.statText}>Заявок всего: {invites.length}</Text>
        <Text style={styles.statText}>Подтверждено: {confirmedCount}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Мои приглашения</Text>
        {invites.length === 0 ? (
          <Text style={styles.emptyText}>У вас пока нет заявок по коду</Text>
        ) : (
          invites.map((invite) => (
            <View key={invite.id} style={styles.inviteItem}>
              <Text style={styles.inviteName}>{invite.newUser?.name || '—'}</Text>
              <Text style={styles.inviteEmail}>{invite.newUser?.email || ''}</Text>
              <Text style={[styles.inviteStatus, { color: getStatusColor(invite.status) }]}>
                {getStatusText(invite.status)}
              </Text>
              <Text style={styles.inviteDate}>
                {invite.createdAt ? new Date(invite.createdAt).toLocaleDateString('ru-RU') : ''}
              </Text>
              {invite.status === 'PENDING' ? (
                <View style={styles.rowBtns}>
                  <TouchableOpacity
                    style={[styles.miniBtn, styles.miniConfirm]}
                    disabled={busyId === invite.id}
                    onPress={() => onConfirmInvite(invite)}
                  >
                    <Text style={styles.miniBtnText}>Подтвердить</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.miniBtn, styles.miniReject]}
                    disabled={busyId === invite.id}
                    onPress={() => onRejectInvite(invite)}
                  >
                    <Text style={styles.miniBtnText}>Отклонить</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f5f5' },
  muted: { marginTop: 8, color: '#94a3b8' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  cardTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 12, color: '#333' },
  codeContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  code: { flex: 1, fontSize: 22, fontWeight: 'bold', letterSpacing: 2, color: '#526b57', marginRight: 8 },
  copyButton: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#e2e8f0', borderRadius: 8 },
  copyButtonText: { fontSize: 14, fontWeight: '600', color: '#334155' },
  shareButton: { backgroundColor: '#526b57', padding: 12, borderRadius: 8, alignItems: 'center' },
  shareButtonText: { color: '#fff', fontWeight: 'bold' },
  statText: { fontSize: 16, marginBottom: 8, color: '#555' },
  inviteItem: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#eee', paddingVertical: 12 },
  inviteName: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  inviteEmail: { fontSize: 14, color: '#666', marginTop: 2 },
  inviteStatus: { fontSize: 14, marginTop: 4 },
  inviteDate: { fontSize: 12, color: '#999', marginTop: 4 },
  emptyText: { textAlign: 'center', color: '#999', fontStyle: 'italic' },
  rowBtns: { flexDirection: 'row', marginTop: 10 },
  miniBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginHorizontal: 4 },
  miniConfirm: { backgroundColor: '#4caf50' },
  miniReject: { backgroundColor: '#f44336' },
  miniBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
