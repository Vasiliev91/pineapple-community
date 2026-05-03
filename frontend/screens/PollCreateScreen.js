/**
 * Создание опроса в текущем чате.
 */
import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiCreatePoll } from '../services/api';

export default function PollCreateScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const route = useRoute();
  const { token } = useAuth();
  const chatId = route.params?.chatId;

  const [question, setQuestion] = useState('');
  const [type, setType] = useState('SINGLE');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!token || !chatId) return;
    const opts = [optA, optB, optC]
      .map((s) => s.trim())
      .filter(Boolean);
    if (!question.trim()) {
      Alert.alert('Проверка', 'Введите вопрос');
      return;
    }
    if (opts.length < 2) {
      Alert.alert('Проверка', 'Добавьте минимум два непустых варианта');
      return;
    }
    setBusy(true);
    try {
      const { poll } = await apiCreatePoll(token, {
        chatRoomId: chatId,
        question: question.trim(),
        type,
        options: opts,
        isAnonymous: false,
        allowChange: true,
      });
      navigation.replace('PollResults', { pollId: poll.id, chatId });
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось создать опрос');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.inner}>
      <Card>
        <Text style={styles.label}>Вопрос</Text>
        <TextInput
          style={styles.input}
          value={question}
          onChangeText={setQuestion}
          placeholder="О чём голосуем?"
          multiline
        />

        <Text style={styles.label}>Тип</Text>
        <View style={styles.types}>
          {[
            { id: 'SINGLE', t: 'Один ответ' },
            { id: 'MULTIPLE', t: 'Несколько' },
            { id: 'RANKING', t: 'Ранжирование' },
          ].map((x) => (
            <Button
              key={x.id}
              title={x.t}
              variant={type === x.id ? 'primary' : 'secondary'}
              onPress={() => setType(x.id)}
              style={styles.typeBtn}
            />
          ))}
        </View>

        <Text style={styles.label}>Варианты (минимум два)</Text>
        <TextInput style={styles.input} value={optA} onChangeText={setOptA} placeholder="Вариант 1" />
        <TextInput style={styles.input} value={optB} onChangeText={setOptB} placeholder="Вариант 2" />
        <TextInput style={styles.input} value={optC} onChangeText={setOptC} placeholder="Вариант 3 (необязательно)" />

        <Button title="Создать опрос" onPress={submit} disabled={busy} style={styles.submit} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#f8fafc' },
  inner: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  types: { gap: 8, marginBottom: 8 },
  typeBtn: {},
  submit: { marginTop: 16 },
});
