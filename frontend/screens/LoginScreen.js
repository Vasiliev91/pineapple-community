/**
 * Вход: email / password; долгое нажатие на иконку Pineapple — скрытый вход в режим бога.
 */
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useAuth } from '../context/AuthContext';

function formatLoginError(message) {
  const m = String(message || '');
  if (/не подтвержд/i.test(m)) {
    return { title: 'Аккаунт не подтверждён', body: m };
  }
  if (/заблокирован|Причина:/i.test(m)) {
    const until = m.match(/До:\s*(.+)$/im);
    const body = until ? `Забанен до: ${until[1].trim()}` : m;
    return { title: 'Аккаунт заблокирован', body };
  }
  return { title: 'Ошибка входа', body: m || 'Не удалось войти' };
}

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    setBusy(true);
    try {
      await login(email.trim(), password);
      /* Редирект на главный блок: RootNavigator переключится по isAuthenticated */
    } catch (e) {
      const { title, body } = formatLoginError(e.message);
      Alert.alert(title, body);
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
        <Pressable
          onLongPress={() => navigation.navigate('GodModeLogin')}
          delayLongPress={900}
          style={styles.logoBtn}
          accessibilityHint="Долгое нажатие открывает служебный вход"
        >
          <MaterialCommunityIcons name="fruit-pineapple" size={72} color="#ca8a04" />
        </Pressable>
        <Text style={styles.title}>Вход</Text>
        <Text style={styles.sub}>Доступ только для одобренных участников</Text>
        <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Input label="Пароль" value={password} onChangeText={setPassword} secureTextEntry />
        <Button title={busy ? 'Вход…' : 'Войти'} onPress={onSubmit} disabled={busy} />
        <View style={styles.footer}>
          <Text style={styles.muted}>Нет аккаунта?</Text>
          <Button title="Регистрация" variant="secondary" onPress={() => navigation.navigate('Register')} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  container: { padding: 24, paddingTop: 48 },
  logoBtn: { alignSelf: 'center', marginBottom: 16, padding: 8 },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
    textAlign: 'center',
  },
  sub: { fontSize: 15, color: '#64748b', marginBottom: 24 },
  footer: { marginTop: 24, gap: 8 },
  muted: { fontSize: 14, color: '#64748b' },
});
