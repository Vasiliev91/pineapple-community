/**
 * Анкеты участников: объединение GET /api/profiles/group/:id по всем группам пользователя
 * (глобального списка анкет на сервере нет — закрытое сообщество).
 */
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import ProfileComments from '../components/ProfileComments';
import ProfileRatingStars from '../components/ProfileRatingStars';
import { Button } from '../components/Button';
import SecureText from '../components/SecureText';
import { profileCustomFieldRows } from '../config/profileCustomFieldsSchema';
import { useAuth } from '../context/AuthContext';
import { useGodMode } from '../context/GodModeProvider';
import useSecureScreen from '../hooks/useSecureScreen';
import { loadMergedProfilesFromMyGroups } from '../services/loadMergedProfilesFromMyGroups';

export default function ProfilesScreen() {
  useSecureScreen({ disableOnUnmount: false });

  const { token, user } = useAuth();
  const { filterUserRows } = useGodMode();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    if (!user?.id) {
      setItems([]);
      return;
    }
    /* Последовательные запросы по группам — каждый защищён checkGroupMembership на сервере */
    const merged = await loadMergedProfilesFromMyGroups(token, user.id);
    setItems(merged);
  }, [token, user?.id]);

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
            setItems([]);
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

  /** Скрываем учётки GOD от других пользователей (видны только самому себе). */
  const visibleItems = useMemo(() => {
    const users = items.map((p) => p.user).filter(Boolean);
    const allowedIds = new Set(filterUserRows(users, user?.id).map((u) => u.id));
    return items.filter((p) => p.user?.id != null && allowedIds.has(p.user.id));
  }, [items, filterUserRows, user?.id]);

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

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Загрузка анкет…</Text>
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
    <FlatList
      data={visibleItems}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      renderItem={({ item }) => {
        const customRows = profileCustomFieldRows(item.customFields);
        return (
          <Card>
            <SecureText style={styles.name}>{item.user?.name || 'Участник'}</SecureText>
            <SecureText style={styles.meta}>{item.user?.email}</SecureText>
            {item.bio ? <SecureText style={styles.body}>{item.bio}</SecureText> : null}
            {item.interests?.length ? (
              <SecureText style={styles.tags}>Интересы: {item.interests.join(', ')}</SecureText>
            ) : null}
            {customRows.length ? (
              <View style={styles.customFieldsBlock}>
                {customRows.map((row) => (
                  <View key={row.key} style={styles.customFieldRow}>
                    <SecureText style={styles.customFieldLine}>
                      <SecureText style={styles.customFieldLabel}>{row.label}: </SecureText>
                      <SecureText style={styles.customFieldValue}>{row.value}</SecureText>
                    </SecureText>
                  </View>
                ))}
              </View>
            ) : null}
            {item.user?.id != null ? (
              <>
                <ProfileRatingStars profileOwnerUserId={item.user.id} />
                <ProfileComments profileId={item.id} />
              </>
            ) : null}
          </Card>
        );
      }}
      ListEmptyComponent={<Text style={styles.muted}>Анкет пока нет</Text>}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 32, backgroundColor: '#f8fafc', flexGrow: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 24, backgroundColor: '#f8fafc' },
  name: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginBottom: 8 },
  body: { fontSize: 15, color: '#334155', lineHeight: 22 },
  tags: { marginTop: 6, fontSize: 13, color: '#475569', lineHeight: 18 },
  customFieldsBlock: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e2e8f0' },
  customFieldRow: { marginBottom: 2 },
  customFieldLine: { fontSize: 13, lineHeight: 18, flexWrap: 'wrap' },
  customFieldLabel: { color: '#64748b', fontWeight: '600' },
  customFieldValue: { color: '#334155' },
  muted: { textAlign: 'center', color: '#94a3b8', marginTop: 24 },
  errorText: { color: '#b91c1c', fontSize: 15, textAlign: 'center', marginBottom: 8 },
});
