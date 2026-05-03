/**
 * Профиль: данные, bio, интересы, кастомные поля (из JSON-схемы), аватар, выход.
 */
import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';

import { Button } from '../components/Button';
import SecureImage from '../components/SecureImage';
import SecureText from '../components/SecureText';
import { CUSTOM_FIELDS_SCHEMA } from '../config/profileCustomFieldsSchema';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { apiGetMyProfile, apiPatchMyProfile, apiUploadAvatarForm } from '../services/api';

function normalizeSelectOptions(options) {
  if (!Array.isArray(options)) return [];
  return options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
}

function normalizeLoadedCustomFields(raw) {
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
  for (const def of CUSTOM_FIELDS_SCHEMA) {
    const v = base[def.key];
    if (v === undefined) {
      base[def.key] = '';
      continue;
    }
    if (def.type === 'number') {
      base[def.key] = v == null || v === '' ? '' : String(typeof v === 'number' ? v : Number(v));
      if (base[def.key] === 'NaN') base[def.key] = '';
    } else {
      base[def.key] = v == null ? '' : String(v);
    }
  }
  return base;
}

function coerceCustomFieldsForApi(fields) {
  const out = { ...fields };
  const schemaKeys = new Set(CUSTOM_FIELDS_SCHEMA.map((d) => d.key));
  for (const def of CUSTOM_FIELDS_SCHEMA) {
    const v = out[def.key];
    if (def.type === 'number') {
      if (v === '' || v == null) out[def.key] = null;
      else {
        const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
        out[def.key] = Number.isFinite(n) ? n : null;
      }
    } else if (def.type === 'text' || def.type === 'date' || def.type === 'select') {
      out[def.key] = v == null || String(v).trim() === '' ? null : String(v).trim();
    }
  }
  for (const k of Object.keys(out)) {
    if (schemaKeys.has(k)) continue;
    const val = out[k];
    if (val === undefined) delete out[k];
  }
  return out;
}

function openPanel(navigation, name) {
  const parent = navigation.getParent?.();
  if (parent) {
    parent.navigate(name);
  } else {
    navigation.navigate(name);
  }
}

export default function ProfileScreen({ navigation }) {
  useSecureScreen({ disableOnUnmount: false });

  const { token, user, logout, refreshMe, clearSelectedGroup, unreadCount, refreshUnreadCount } = useAuth();
  const [profile, setProfile] = useState(null);
  const [bio, setBio] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [customFields, setCustomFields] = useState({});
  const [selectFieldKey, setSelectFieldKey] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const p = await apiGetMyProfile(token);
    setProfile(p);
    setBio(p.bio || '');
    setInterestsText(Array.isArray(p.interests) ? p.interests.join(', ') : '');
    setCustomFields(normalizeLoadedCustomFields(p.customFields));
  }, [token]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => {
            clearSelectedGroup();
            navigation.navigate('HomeTab');
          }}
          style={{ marginRight: 16, paddingVertical: 4 }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.headerLink}>Сменить группу</Text>
        </Pressable>
      ),
    });
  }, [navigation, clearSelectedGroup]);

  useFocusEffect(
    useCallback(() => {
      refreshUnreadCount();
      let cancel = false;
      (async () => {
        try {
          await load();
        } catch {
          if (!cancel) setProfile(null);
        }
      })();
      return () => {
        cancel = true;
      };
    }, [load, refreshUnreadCount]),
  );

  function setCustomField(key, value) {
    setCustomFields((prev) => ({ ...prev, [key]: value }));
  }

  async function onSaveProfile() {
    const interests = interestsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSaving(true);
    try {
      const updated = await apiPatchMyProfile(token, {
        bio: bio.trim() || null,
        interests,
        customFields: coerceCustomFieldsForApi(customFields),
      });
      setProfile(updated);
      setCustomFields(normalizeLoadedCustomFields(updated.customFields));
      await refreshMe();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  async function onPickAvatar() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Нужен доступ', 'Разрешите доступ к фото');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const file = {
      uri: asset.uri,
      type: asset.mimeType || 'image/jpeg',
      name: asset.fileName || 'avatar.jpg',
    };
    try {
      const updated = await apiUploadAvatarForm(token, file);
      setProfile(updated);
      if (updated?.customFields) setCustomFields(normalizeLoadedCustomFields(updated.customFields));
      await refreshMe();
    } catch (e) {
      Alert.alert('Ошибка загрузки', e.message || String(e));
    }
  }

  const avatarMediaId =
    profile?.media?.find((m) => m.type === 'IMAGE' && profile?.avatar && m.url === profile.avatar)?.id ??
    profile?.media?.filter((m) => m.type === 'IMAGE').sort((a, b) => b.id - a.id)[0]?.id;

  const selectFieldDef = selectFieldKey ? CUSTOM_FIELDS_SCHEMA.find((d) => d.key === selectFieldKey) : null;
  const selectOptions = normalizeSelectOptions(selectFieldDef?.options);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        {avatarMediaId != null ? (
          <SecureImage mediaId={avatarMediaId} style={styles.avatar} resizeMode="cover" />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <SecureText style={styles.avatarLetter}>{user?.name?.[0]?.toUpperCase() || '?'}</SecureText>
          </View>
        )}
        <SecureText style={styles.name}>
          {user?.role === 'GOD' ? '👑 ' : ''}
          {user?.name}
        </SecureText>
        <SecureText style={styles.email}>{user?.email}</SecureText>
        <SecureText style={styles.role}>Роль: {user?.role}</SecureText>
      </View>

      <Button title="Сменить аватар" variant="secondary" onPress={onPickAvatar} />

      <Text style={styles.label}>О себе</Text>
      <TextInput
        value={bio}
        onChangeText={setBio}
        placeholder="Коротко о себе"
        style={styles.input}
        multiline
      />

      <Text style={styles.label}>Интересы (через запятую)</Text>
      <TextInput
        value={interestsText}
        onChangeText={setInterestsText}
        placeholder="музыка, спорт, IT"
        style={styles.input}
      />

      {CUSTOM_FIELDS_SCHEMA.length ? (
        <>
          <Text style={styles.label}>Дополнительно</Text>
          {CUSTOM_FIELDS_SCHEMA.map((def) => {
            const v = customFields[def.key];
            if (def.type === 'text' || def.type === 'date') {
              return (
                <View key={def.key} style={styles.customFieldBlock}>
                  <Text style={styles.customFieldLabel}>{def.label}</Text>
                  <TextInput
                    value={v == null ? '' : String(v)}
                    onChangeText={(t) => setCustomField(def.key, t)}
                    placeholder={def.type === 'date' ? '2026-01-15' : ''}
                    style={styles.input}
                    keyboardType={def.type === 'date' ? 'numbers-and-punctuation' : 'default'}
                  />
                </View>
              );
            }
            if (def.type === 'number') {
              return (
                <View key={def.key} style={styles.customFieldBlock}>
                  <Text style={styles.customFieldLabel}>{def.label}</Text>
                  <TextInput
                    value={v == null ? '' : String(v)}
                    onChangeText={(t) => setCustomField(def.key, t)}
                    style={styles.input}
                    keyboardType="decimal-pad"
                  />
                </View>
              );
            }
            if (def.type === 'select') {
              const opts = normalizeSelectOptions(def.options);
              const currentVal = v == null || v === '' ? '' : String(v);
              const currentLabel =
                opts.find((o) => String(o.value) === currentVal)?.label ?? (currentVal ? currentVal : 'Выберите…');
              return (
                <View key={def.key} style={styles.customFieldBlock}>
                  <Text style={styles.customFieldLabel}>{def.label}</Text>
                  <Pressable
                    onPress={() => setSelectFieldKey(def.key)}
                    style={({ pressed }) => [styles.selectTrigger, pressed && styles.selectTriggerPressed]}
                  >
                    <SecureText style={styles.selectTriggerText}>{currentLabel}</SecureText>
                    <Text style={styles.selectChevron}>▼</Text>
                  </Pressable>
                </View>
              );
            }
            return null;
          })}
        </>
      ) : null}

      <Button title={saving ? 'Сохранение…' : 'Сохранить профиль'} onPress={onSaveProfile} disabled={saving} />

      <Modal visible={!!selectFieldKey} transparent animationType="fade" onRequestClose={() => setSelectFieldKey(null)}>
        <Pressable style={styles.selectModalBg} onPress={() => setSelectFieldKey(null)}>
          <Pressable style={styles.selectModalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.selectModalTitle}>{selectFieldDef?.label}</Text>
            <ScrollView style={styles.selectModalList} keyboardShouldPersistTaps="handled">
              {selectOptions.map((opt) => (
                <Pressable
                  key={String(opt.value)}
                  style={({ pressed }) => [styles.selectOption, pressed && styles.selectOptionPressed]}
                  onPress={() => {
                    setCustomField(selectFieldKey, String(opt.value));
                    setSelectFieldKey(null);
                  }}
                >
                  <SecureText style={styles.selectOptionText}>{opt.label}</SecureText>
                </Pressable>
              ))}
              <Pressable
                style={({ pressed }) => [styles.selectOption, pressed && styles.selectOptionPressed]}
                onPress={() => {
                  setCustomField(selectFieldKey, '');
                  setSelectFieldKey(null);
                }}
              >
                <Text style={styles.selectOptionClear}>Сбросить</Text>
              </Pressable>
            </ScrollView>
            <Button title="Закрыть" variant="secondary" onPress={() => setSelectFieldKey(null)} />
          </Pressable>
        </Pressable>
      </Modal>

      <TouchableOpacity style={styles.menuItem} onPress={() => openPanel(navigation, 'CommunityChats')}>
        <Text style={styles.menuItemText}>Чаты сообщества</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.menuItem} onPress={() => openPanel(navigation, 'RulesStandalone')}>
        <Text style={styles.menuItemText}>Правила</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.menuItem} onPress={() => openPanel(navigation, 'InviteScreen')}>
        <Text style={styles.menuItemText}>Мои приглашения</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.menuItem} onPress={() => openPanel(navigation, 'NotificationScreen')}>
        <Text style={styles.menuItemText}>Уведомления</Text>
        {unreadCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <TouchableOpacity style={styles.menuItem} onPress={() => openPanel(navigation, 'EventsScreen')}>
        <Text style={styles.menuItemText}>Мероприятия</Text>
      </TouchableOpacity>

      {user?.role === 'SUPER_ADMIN' ? (
        <TouchableOpacity style={styles.menuItem} onPress={() => openPanel(navigation, 'AuditLogScreen')}>
          <Text style={styles.menuItemText}>Журнал действий</Text>
        </TouchableOpacity>
      ) : null}

      {user?.role === 'MODERATOR' || user?.role === 'SUPER_ADMIN' ? (
        <View style={styles.gap}>
          <Button title="Админ-панель" onPress={() => openPanel(navigation, 'AdminPanel')} />
        </View>
      ) : null}

      {user?.role === 'SUPER_ADMIN' ? (
        <View style={styles.gap}>
          <Button title="SuperAdmin панель" onPress={() => openPanel(navigation, 'SuperAdminPanel')} />
        </View>
      ) : null}

      {user?.role === 'GOD' ? (
        <View style={styles.gap}>
          <Button
            title="Выйти из режима бога"
            variant="secondary"
            onPress={() => {
              Alert.alert('Выход', 'Выйти из режима бога и вернуться на экран входа?', [
                { text: 'Отмена', style: 'cancel' },
                { text: 'Выйти', style: 'destructive', onPress: () => logout() },
              ]);
            }}
          />
        </View>
      ) : null}

      <View style={styles.gap}>
        <Button title="Выйти" variant="secondary" onPress={logout} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 48, backgroundColor: '#f8fafc' },
  header: { alignItems: 'center', marginBottom: 20 },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: 12 },
  avatarPlaceholder: {
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetter: { fontSize: 36, color: '#64748b', fontWeight: '600' },
  name: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
  email: { fontSize: 15, color: '#475569', marginTop: 4 },
  role: { fontSize: 14, color: '#64748b', marginTop: 6 },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginTop: 16, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    minHeight: 44,
  },
  gap: { marginTop: 16 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  menuItemText: { fontSize: 16, color: '#0f172a', fontWeight: '600' },
  badge: {
    backgroundColor: '#f44336',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 8,
    minWidth: 22,
    alignItems: 'center',
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  headerLink: { color: '#2563eb', fontSize: 15, fontWeight: '600' },
  customFieldBlock: { marginBottom: 4 },
  customFieldLabel: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 6, marginTop: 8 },
  selectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
    minHeight: 44,
  },
  selectTriggerPressed: { backgroundColor: '#f1f5f9' },
  selectTriggerText: { fontSize: 16, color: '#0f172a', flex: 1 },
  selectChevron: { fontSize: 10, color: '#64748b', marginLeft: 8 },
  selectModalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  selectModalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, maxHeight: '70%' },
  selectModalList: { maxHeight: 320, marginBottom: 12 },
  selectModalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 12, color: '#0f172a' },
  selectOption: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 4,
    backgroundColor: '#f8fafc',
  },
  selectOptionPressed: { backgroundColor: '#e2e8f0' },
  selectOptionText: { fontSize: 16, color: '#0f172a' },
  selectOptionClear: { fontSize: 16, color: '#64748b' },
});
