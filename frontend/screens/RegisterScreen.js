/**
 * Регистрация: проверка паролей, Alert после успешной заявки.
 */
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useAuth } from '../context/AuthContext';

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    if (password !== confirmPassword) {
      Alert.alert('Ошибка', 'Пароли не совпадают');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Ошибка', 'Пароль не короче 6 символов');
      return;
    }
    const code = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 6) {
      Alert.alert('Ошибка', 'Укажите код приглашения от участника сообщества (минимум 6 символов)');
      return;
    }
    setBusy(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password, inviteCode: code });
      Alert.alert(
        'Заявка отправлена',
        'Дождитесь подтверждения от пригласившего участника, затем войдите в приложение.',
        [{ text: 'OK', onPress: () => navigation.navigate('Login') }],
      );
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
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
        <Text style={styles.title}>Регистрация</Text>
        <Text style={styles.sub}>
          Закрытое сообщество: регистрация только по коду приглашения одобренного участника и его подтверждению.
        </Text>
        <Input label="Имя" value={name} onChangeText={setName} autoCapitalize="words" />
        <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Input label="Пароль" value={password} onChangeText={setPassword} secureTextEntry />
        <Input
          label="Повтор пароля"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />
        <Input
          label="Код приглашения"
          value={inviteCode}
          onChangeText={setInviteCode}
          placeholder="Код участника Pineapple"
          autoCapitalize="characters"
        />
        <Button title={busy ? 'Отправка…' : 'Отправить заявку'} onPress={onSubmit} disabled={busy} />
        <View style={styles.footer}>
          <Button title="Уже есть аккаунт" variant="secondary" onPress={() => navigation.navigate('Login')} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  container: { padding: 24, paddingTop: 48 },
  title: { fontSize: 28, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  sub: { fontSize: 15, color: '#64748b', marginBottom: 24 },
  footer: { marginTop: 24 },
});
