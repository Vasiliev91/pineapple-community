/**
 * Анонимная оценка анкеты (1–5 звёзд). Сервер хранит голос привязанным к пользователю,
 * но другим участникам сообщества видна только агрегированная средняя оценка.
 */
import React, { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { apiGetProfileRating, apiRateProfile } from '../services/api';

export default function ProfileRatingStars({ profileOwnerUserId, onRatingUpdated }) {
  const { token, user } = useAuth();
  const [aggregate, setAggregate] = useState(0);
  const [ratingCount, setRatingCount] = useState(0);
  const [myScore, setMyScore] = useState(null);
  const [loading, setLoading] = useState(false);

  const isSelf = user?.id === profileOwnerUserId;

  const loadRating = useCallback(async () => {
    if (!token || profileOwnerUserId == null) return;
    try {
      const data = await apiGetProfileRating(token, profileOwnerUserId);
      setAggregate(Number(data?.rating) || 0);
      setRatingCount(Number(data?.ratingCount) || 0);
      setMyScore(data?.myScore != null ? Number(data.myScore) : null);
    } catch {
      setAggregate(0);
      setRatingCount(0);
      setMyScore(null);
    }
  }, [token, profileOwnerUserId]);

  useFocusEffect(
    useCallback(() => {
      loadRating();
    }, [loadRating]),
  );

  async function handleRate(score) {
    if (!token || loading || isSelf || myScore != null) return;
    setLoading(true);
    try {
      await apiRateProfile(token, profileOwnerUserId, score);
      setMyScore(score);
      await loadRating();
      onRatingUpdated?.();
      Alert.alert('Спасибо', 'Анонимная оценка сохранена');
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось сохранить оценку');
      await loadRating();
    } finally {
      setLoading(false);
    }
  }

  if (isSelf) {
    return (
      <View style={styles.container}>
        <Text style={styles.label}>Рейтинг анкеты</Text>
        <Text style={styles.ratingText}>
          {ratingCount > 0 ? `${aggregate.toFixed(1)} / 5 · ${ratingCount} оценок` : 'Пока нет оценок'}
        </Text>
        <Text style={styles.note}>Свою анкету оценивать нельзя</Text>
      </View>
    );
  }

  const disabled = loading || myScore != null;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Рейтинг пользователя (анонимно)</Text>
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            onPress={() => handleRate(star)}
            disabled={disabled}
            style={styles.starBtn}
            accessibilityRole="button"
            accessibilityLabel={`Оценить на ${star}`}
          >
            <Text
              style={[
                styles.star,
                star <= Math.round(aggregate) ? styles.starHot : null,
                myScore != null && star <= myScore ? styles.starMine : null,
              ]}
            >
              ★
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.ratingText}>
        {ratingCount > 0 ? `${aggregate.toFixed(1)} / 5 · ${ratingCount} оценок` : 'Нет оценок'}
      </Text>
      <Text style={styles.note}>Анонимно · только при общей группе · один голос на профиль</Text>
      {myScore != null ? <Text style={styles.done}>Вы уже поставили оценку</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  label: { fontSize: 14, color: '#475569', marginBottom: 8, fontWeight: '600' },
  starsRow: { flexDirection: 'row' },
  starBtn: { padding: 4 },
  star: { fontSize: 30, color: '#cbd5e1' },
  starHot: { color: '#fbbf24' },
  starMine: { color: '#2563eb' },
  ratingText: { fontSize: 14, fontWeight: '700', marginTop: 8, color: '#0f172a' },
  note: { fontSize: 11, color: '#94a3b8', marginTop: 6, textAlign: 'center' },
  done: { fontSize: 12, color: '#2563eb', marginTop: 6, fontWeight: '600' },
});
