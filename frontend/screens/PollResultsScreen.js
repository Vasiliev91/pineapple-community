/**
 * Просмотр опроса, голосование и результаты.
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiClosePoll,
  apiGetPoll,
  apiGetPollResults,
  apiVote,
} from '../services/api';

export default function PollResultsScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const route = useRoute();
  const { token, user } = useAuth();
  const pollId = route.params?.pollId;

  const [poll, setPoll] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [voteBusy, setVoteBusy] = useState(false);
  const [selectedSingle, setSelectedSingle] = useState(null);
  const [selectedMulti, setSelectedMulti] = useState({});
  const [rankDrafts, setRankDrafts] = useState({});

  const load = useCallback(async () => {
    if (!token || !pollId) return;
    const [p, r] = await Promise.all([
      apiGetPoll(token, pollId),
      apiGetPollResults(token, pollId),
    ]);
    setPoll(p);
    setResults(r);
    setSelectedSingle(p.userVotes?.[0] ?? p.userVote ?? null);
    const multi = {};
    (p.userVotes || []).forEach((id) => {
      multi[id] = true;
    });
    setSelectedMulti(multi);
    const ranks = {};
    (p.options || []).forEach((opt) => {
      ranks[opt.id] = '';
    });
    setRankDrafts(ranks);
  }, [token, pollId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) Alert.alert('Ошибка', e.message || 'Не удалось загрузить опрос');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  const toggleMulti = (id) => {
    setSelectedMulti((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const submitVote = async () => {
    if (!token || !poll) return;
    setVoteBusy(true);
    try {
      if (poll.type === 'SINGLE') {
        if (!selectedSingle) {
          Alert.alert('Выберите вариант');
          return;
        }
        await apiVote(token, poll.id, { optionIds: [selectedSingle] });
      } else if (poll.type === 'MULTIPLE') {
        const ids = Object.keys(selectedMulti)
          .filter((k) => selectedMulti[k])
          .map(Number);
        await apiVote(token, poll.id, { optionIds: ids });
      } else if (poll.type === 'RANKING') {
        const ranks = {};
        Object.entries(rankDrafts).forEach(([k, v]) => {
          const n = Number(String(v).trim());
          if (Number.isInteger(n)) ranks[k] = n;
        });
        if (Object.keys(ranks).length === 0) {
          Alert.alert('Укажите ранги (целые числа) хотя бы для одного варианта');
          return;
        }
        await apiVote(token, poll.id, { ranks });
      }
      await load();
      Alert.alert('Готово', 'Голос учтён');
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    } finally {
      setVoteBusy(false);
    }
  };

  const closePoll = () => {
    Alert.alert('Закрыть опрос?', undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Закрыть',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiClosePoll(token, pollId);
            await load();
          } catch (e) {
            Alert.alert('Ошибка', e.message);
          }
        },
      },
    ]);
  };

  if (!pollId) {
    return (
      <View style={styles.centered}>
        <Text>Некорректный опрос</Text>
      </View>
    );
  }

  if (loading || !poll || !results) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#2563eb" />
      </View>
    );
  }

  const canVote =
    poll.isActive &&
    (!poll.expiresAt || new Date(poll.expiresAt) > new Date()) &&
    (poll.allowChange || !poll.userVotes?.length);

  const showClose =
    poll.authorId === user?.id || user?.role === 'SUPER_ADMIN';

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.inner}>
      <Card>
        <Text style={styles.question}>{poll.question}</Text>
        <Text style={styles.meta}>
          Тип: {poll.type} · голосов: {results.totalVotes}
          {!poll.isActive ? ' · закрыт' : ''}
        </Text>
        {showClose && poll.isActive ? (
          <Button title="Закрыть опрос" variant="secondary" onPress={closePoll} style={styles.mb} />
        ) : null}
      </Card>

      <Card>
        <Text style={styles.section}>Результаты</Text>
        {(results.options || []).map((opt) => (
          <View key={opt.id} style={styles.resultRow}>
            <Text style={styles.optText}>{opt.text}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${Math.min(100, opt.percentage)}%` }]} />
            </View>
            <Text style={styles.pct}>
              {opt.votesCount} ({opt.percentage.toFixed(0)}%)
            </Text>
          </View>
        ))}
      </Card>

      {canVote ? (
        <Card>
          <Text style={styles.section}>Ваш голос</Text>
          {poll.type === 'SINGLE'
            ? poll.options.map((opt) => (
                <Pressable
                  key={opt.id}
                  style={[styles.choice, selectedSingle === opt.id && styles.choiceOn]}
                  onPress={() => setSelectedSingle(opt.id)}
                >
                  <Text>{opt.text}</Text>
                </Pressable>
              ))
            : null}
          {poll.type === 'MULTIPLE'
            ? poll.options.map((opt) => (
                <Pressable
                  key={opt.id}
                  style={[styles.choice, selectedMulti[opt.id] && styles.choiceOn]}
                  onPress={() => toggleMulti(opt.id)}
                >
                  <Text>{opt.text}</Text>
                </Pressable>
              ))
            : null}
          {poll.type === 'RANKING'
            ? poll.options.map((opt) => (
                <View key={opt.id} style={styles.rankRow}>
                  <Text style={{ flex: 1 }}>{opt.text}</Text>
                  <TextInput
                    style={styles.rankInput}
                    keyboardType="number-pad"
                    placeholder="Ранг"
                    value={rankDrafts[opt.id] != null ? String(rankDrafts[opt.id]) : ''}
                    onChangeText={(t) =>
                      setRankDrafts((prev) => ({ ...prev, [opt.id]: t }))
                    }
                  />
                </View>
              ))
            : null}
          <Button title="Отправить голос" onPress={submitVote} disabled={voteBusy} />
        </Card>
      ) : (
        <Text style={styles.closed}>Голосование недоступно (закрыто или уже без смены голоса).</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#f8fafc' },
  inner: { padding: 16, paddingBottom: 40 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  question: { fontSize: 20, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  meta: { fontSize: 13, color: '#64748b', marginBottom: 8 },
  mb: { marginTop: 8 },
  section: { fontSize: 16, fontWeight: '700', marginBottom: 12, color: '#0f172a' },
  resultRow: { marginBottom: 14 },
  optText: { fontSize: 15, color: '#334155', marginBottom: 6 },
  barTrack: {
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: { height: 8, backgroundColor: '#2563eb', borderRadius: 4 },
  pct: { fontSize: 12, color: '#64748b', marginTop: 4 },
  choice: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  choiceOn: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  rankRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 8 },
  rankInput: {
    width: 72,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  closed: { textAlign: 'center', color: '#64748b', marginTop: 12 },
});
