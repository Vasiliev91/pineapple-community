/**
 * Правила сообщества — текст с сервера (GET /api/rules).
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Card } from '../components/Card';
import { Button } from '../components/Button';
import SecureText from '../components/SecureText';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiGetRules } from '../services/api';

function splitRuleLines(content) {
  if (!content || !String(content).trim()) return [];
  return String(content)
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function RulesScreen() {
  useSecureScreen({ disableOnUnmount: false });

  const { token } = useAuth();
  const [content, setContent] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    const data = await apiGetRules(token);
    setContent(typeof data?.content === 'string' ? data.content : '');
    setUpdatedAt(data?.updatedAt ?? null);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) {
            setError(e.message || String(e));
            setContent('');
            setUpdatedAt(null);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    setError(null);
    try {
      await load();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setRefreshing(false);
    }
  }

  const lines = splitRuleLines(content);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Загрузка правил…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
        <Button title="Повторить" onPress={onRefresh} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Card>
        <Text style={styles.h}>Правила закрытого сообщества</Text>
        <Text style={styles.intro}>
          Участие в сообществе означает согласие с нижеперечисленными правилами. Они могут быть дополнены правилами отдельных
          групп.
        </Text>
        {updatedAt ? (
          <SecureText style={styles.updated}>
            Обновлено:{' '}
            {new Date(updatedAt).toLocaleString('ru-RU', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </SecureText>
        ) : null}
        {lines.length === 0 ? (
          <SecureText style={styles.empty}>Текст правил пока не задан.</SecureText>
        ) : (
          lines.map((text, i) => (
            <SecureText key={i} style={styles.item}>
              <Text style={styles.num}>{i + 1}. </Text>
              {text}
            </SecureText>
          ))
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, backgroundColor: '#f8fafc' },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: '#f8fafc',
  },
  h: { fontSize: 20, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  intro: { fontSize: 15, color: '#475569', lineHeight: 22, marginBottom: 12 },
  updated: { fontSize: 12, color: '#94a3b8', marginBottom: 16 },
  item: { fontSize: 15, color: '#334155', lineHeight: 22, marginBottom: 12 },
  num: { fontWeight: '700', color: '#0f172a' },
  empty: { fontSize: 15, color: '#64748b', fontStyle: 'italic' },
  muted: { color: '#94a3b8', fontSize: 14 },
  errorText: { color: '#b91c1c', fontSize: 15, textAlign: 'center', marginBottom: 8 },
});
