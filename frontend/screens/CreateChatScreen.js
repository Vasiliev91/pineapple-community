/**
 * Создание комнаты: название, описание, тип, пароль для PROTECTED.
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
import { useNavigation } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiCreateChat } from '../services/api';

export default function CreateChatScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const { token } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('PUBLIC');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!token) return;
    if (!name.trim()) {
      Alert.alert('Проверка', 'Укажите название');
      return;
    }
    if (type === 'PROTECTED' && !password.trim()) {
      Alert.alert('Проверка', 'Задайте пароль для защищённого чата');
      return;
    }
    setBusy(true);
    try {
      const room = await apiCreateChat(token, {
        name: name.trim(),
        description: description.trim() || undefined,
        type,
        password: type === 'PROTECTED' ? password : undefined,
      });
      navigation.replace('ChatRoom', {
        chatId: room.id,
        chatName: room.name,
        chatType: room.type,
      });
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось создать чат');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.inner}>
      <Card>
        <Text style={styles.label}>Название</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Тема чата" />

        <Text style={styles.label}>Описание</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          placeholder="Необязательно"
          multiline
        />

        <Text style={styles.label}>Тип</Text>
        <View style={styles.types}>
          {[
            { id: 'PUBLIC', title: 'Публичный' },
            { id: 'PRIVATE', title: 'Закрытый (приглашение)' },
            { id: 'PROTECTED', title: 'По паролю' },
          ].map((t) => (
            <Button
              key={t.id}
              title={t.title}
              variant={type === t.id ? 'primary' : 'secondary'}
              onPress={() => setType(t.id)}
              style={styles.typeBtn}
            />
          ))}
        </View>

        {type === 'PROTECTED' ? (
          <>
            <Text style={styles.label}>Пароль</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Пароль для участников"
              secureTextEntry
            />
          </>
        ) : null}

        <Button title="Создать" onPress={submit} disabled={busy} style={styles.submit} />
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
    backgroundColor: '#fff',
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  types: { gap: 10, marginTop: 8 },
  typeBtn: { alignItems: 'flex-start' },
  submit: { marginTop: 20 },
});
