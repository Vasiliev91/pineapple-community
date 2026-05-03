/**
 * Отдельный вход для учётной записи GOD (без ссылки на регистрацию).
 * После успеха AuthContext получает токен — показываются те же MainTabs с расширениями для роли GOD.
 */
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useAuth } from '../context/AuthContext';

export default function GodModeLoginScreen() {
  const { godLogin } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    setBusy(true);
    try {
      await godLogin(login.trim(), password);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Неверные учётные данные');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Режим бога</Text>
        <Text style={styles.sub}>
          Специальный вход для мониторинга. Обычная регистрация здесь недоступна.
        </Text>
        <Input
          label="Логин"
          value={login}
          onChangeText={setLogin}
          autoCapitalize="none"
          placeholder="Email или имя учётной записи GOD"
        />
        <Input label="Пароль" value={password} onChangeText={setPassword} secureTextEntry />
        <Button title={busy ? 'Вход…' : 'Войти в режим бога'} onPress={onSubmit} disabled={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#0f172a' },
  container: { padding: 24, paddingTop: 48 },
  title: { fontSize: 26, fontWeight: '700', color: '#f8fafc', marginBottom: 8 },
  sub: { fontSize: 14, color: '#94a3b8', marginBottom: 24, lineHeight: 20 },
});
