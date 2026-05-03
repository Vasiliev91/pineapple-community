/**
 * Журнал действий (SUPER_ADMIN).
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { apiGetAuditLogs, apiGetAuditStats } from '../services/api';

function actionColor(action) {
  switch (action) {
    case 'CREATE':
      return '#16a34a';
    case 'UPDATE':
      return '#2563eb';
    case 'DELETE':
      return '#dc2626';
    case 'BAN':
      return '#ea580c';
    case 'ROLE_CHANGE':
      return '#9333ea';
    default:
      return '#64748b';
  }
}

function countFromGroupRow(row) {
  const c = row?._count;
  if (c && typeof c === 'object' && '_all' in c) return c._all;
  return c ?? 0;
}

export default function AuditLogScreen() {
  const { token } = useAuth();
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const [logsData, statsData] = await Promise.all([
        apiGetAuditLogs(token, { limit: 100 }),
        apiGetAuditStats(token),
      ]);
      setLogs(logsData.logs || []);
      setStats(statsData);
    } catch {
      setLogs([]);
      setStats(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
  }, [loadData]);

  const renderItem = ({ item }) => (
    <View style={styles.logItem}>
      <View style={styles.logHeader}>
        <Text style={styles.userName}>{item.user?.name || `User ${item.userId}`}</Text>
        <Text style={[styles.action, { color: actionColor(item.action) }]}>{item.action}</Text>
      </View>
      <Text style={styles.entity}>
        {item.entity}
        {item.entityId != null ? ` #${item.entityId}` : ''}
      </Text>
      {item.oldValue != null ? (
        <Text style={styles.oldValue}>Было: {JSON.stringify(item.oldValue)}</Text>
      ) : null}
      {item.newValue != null ? (
        <Text style={styles.newValue}>Стало: {JSON.stringify(item.newValue)}</Text>
      ) : null}
      <Text style={styles.date}>{new Date(item.createdAt).toLocaleString('ru-RU')}</Text>
      {item.ipAddress ? <Text style={styles.ip}>IP: {item.ipAddress}</Text> : null}
    </View>
  );

  if (loading && logs.length === 0) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <FlatList
      data={logs}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={styles.listPad}
      ListHeaderComponent={
        stats ? (
          <View style={styles.statsContainer}>
            <Text style={styles.statsTitle}>Статистика</Text>
            <Text style={styles.statsLine}>Записей за 7 дней: {stats.lastWeek}</Text>
            <Text style={styles.statsLine}>
              По действиям:{' '}
              {(stats.byAction || [])
                .map((a) => `${a.action}: ${countFromGroupRow(a)}`)
                .join(', ') || '—'}
            </Text>
            <Text style={styles.statsLine}>
              По сущностям:{' '}
              {(stats.byEntity || [])
                .map((e) => `${e.entity}: ${countFromGroupRow(e)}`)
                .join(', ') || '—'}
            </Text>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  listPad: { padding: 12, paddingBottom: 32 },
  statsContainer: {
    padding: 14,
    backgroundColor: '#e0f2fe',
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  statsTitle: { fontWeight: '700', marginBottom: 8, color: '#0c4a6e' },
  statsLine: { fontSize: 13, color: '#0f172a', marginBottom: 4 },
  logItem: {
    backgroundColor: '#fff',
    padding: 12,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  logHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  userName: { fontWeight: '700', fontSize: 14, color: '#0f172a', flex: 1, marginRight: 8 },
  action: { fontWeight: '700', fontSize: 12 },
  entity: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  oldValue: { fontSize: 11, color: '#dc2626', marginTop: 2 },
  newValue: { fontSize: 11, color: '#16a34a', marginTop: 2 },
  date: { fontSize: 10, color: '#94a3b8', marginTop: 8 },
  ip: { fontSize: 10, color: '#94a3b8', marginTop: 2 },
});
