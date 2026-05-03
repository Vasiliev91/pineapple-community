/**
 * Панель супер-администратора: все пользователи, баны, все группы.
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import {
  apiCreateGroup,
  apiDeleteGroup,
  apiGetGroups,
  apiGetRules,
  apiPatchGroup,
  apiPutRules,
  apiSuperAdminBan,
  apiSuperAdminBanned,
  apiSuperAdminCreateModerator,
  apiSuperAdminCreateUser,
  apiSuperAdminDeleteModerator,
  apiSuperAdminDeleteUser,
  apiSuperAdminGetUser,
  apiSuperAdminModerators,
  apiSuperAdminPatchRole,
  apiSuperAdminUnban,
  apiSuperAdminUsers,
} from '../services/api';

const BAN_DURATION_OPTIONS = [
  { key: 'forever', label: 'Навсегда' },
  { key: '1d', label: '1 день' },
  { key: '7d', label: '7 дней' },
  { key: '30d', label: '30 дней' },
  { key: 'custom', label: 'Своя дата' },
];

const MS_DAY = 86400000;

function formatBanExpires(iso) {
  if (iso == null || iso === '') return 'Навсегда';
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

function computeExpiresIsoFromDuration(key, customDateStr) {
  if (key === 'forever') return undefined;
  const now = Date.now();
  if (key === '1d') return new Date(now + MS_DAY).toISOString();
  if (key === '7d') return new Date(now + 7 * MS_DAY).toISOString();
  if (key === '30d') return new Date(now + 30 * MS_DAY).toISOString();
  if (key === 'custom') {
    const s = String(customDateStr || '').trim();
    if (!s) return null;
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  }
  return undefined;
}

const CREATE_USER_ROLES = ['MEMBER', 'SUPER_ADMIN'];
const PATCH_ROLE_ROLES = ['MEMBER', 'MODERATOR', 'SUPER_ADMIN'];

const TABS = [
  { key: 'users', label: 'Все пользователи' },
  { key: 'moderators', label: 'Модераторы' },
  { key: 'banned', label: 'Забаненные' },
  { key: 'groups', label: 'Группы' },
  { key: 'rules', label: 'Правила' },
];

export default function SuperAdminPanel() {
  const { token, user } = useAuth();
  const [tab, setTab] = useState('users');

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [search, setSearch] = useState('');

  const [banned, setBanned] = useState([]);
  const [bannedLoading, setBannedLoading] = useState(false);

  const [groups, setGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [editGroup, setEditGroup] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const [roleTarget, setRoleTarget] = useState(null);
  const [banTarget, setBanTarget] = useState(null);
  const [banReason, setBanReason] = useState('');
  const [banDurationKey, setBanDurationKey] = useState('forever');
  const [banCustomDate, setBanCustomDate] = useState('');
  const [banSubmitting, setBanSubmitting] = useState(false);
  const [banPreflightLoading, setBanPreflightLoading] = useState(false);

  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createUserName, setCreateUserName] = useState('');
  const [createUserEmail, setCreateUserEmail] = useState('');
  const [createUserPassword, setCreateUserPassword] = useState('');
  const [createUserRole, setCreateUserRole] = useState('MEMBER');
  const [createUserStatus, setCreateUserStatus] = useState('PENDING');

  const [rulesText, setRulesText] = useState('');
  const [rulesUpdatedAt, setRulesUpdatedAt] = useState(null);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [rulesSaving, setRulesSaving] = useState(false);

  const [moderators, setModerators] = useState([]);
  const [moderatorsLoading, setModeratorsLoading] = useState(false);
  const [createModOpen, setCreateModOpen] = useState(false);
  const [newModEmail, setNewModEmail] = useState('');
  const [newModName, setNewModName] = useState('');
  const [newModPassword, setNewModPassword] = useState('');

  const loadModerators = useCallback(async () => {
    setModeratorsLoading(true);
    try {
      const data = await apiSuperAdminModerators(token);
      setModerators(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setModeratorsLoading(false);
    }
  }, [token]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await apiSuperAdminUsers(token, {
        search: search.trim() || undefined,
      });
      setUsers(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setUsersLoading(false);
    }
  }, [token, search]);

  const loadBanned = useCallback(async () => {
    setBannedLoading(true);
    try {
      const data = await apiSuperAdminBanned(token);
      setBanned(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setBannedLoading(false);
    }
  }, [token]);

  const loadGroups = useCallback(async () => {
    setGroupsLoading(true);
    try {
      const data = await apiGetGroups(token);
      setGroups(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setGroupsLoading(false);
    }
  }, [token]);

  const loadRules = useCallback(async () => {
    setRulesLoading(true);
    try {
      const data = await apiGetRules(token);
      setRulesText(typeof data?.content === 'string' ? data.content : '');
      setRulesUpdatedAt(data?.updatedAt ?? null);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setRulesLoading(false);
    }
  }, [token]);

  const refreshCurrentTab = useCallback(() => {
    if (user?.role !== 'SUPER_ADMIN') return;
    if (tab === 'users') loadUsers();
    else if (tab === 'moderators') loadModerators();
    else if (tab === 'banned') loadBanned();
    else if (tab === 'rules') loadRules();
    else loadGroups();
  }, [user?.role, tab, loadUsers, loadModerators, loadBanned, loadGroups, loadRules]);

  useFocusEffect(
    useCallback(() => {
      refreshCurrentTab();
    }, [refreshCurrentTab]),
  );

  async function applyRole(newRole) {
    if (!roleTarget) return;
    try {
      await apiSuperAdminPatchRole(token, roleTarget.id, newRole);
      setRoleTarget(null);
      await loadUsers();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  function closeBanModal() {
    setBanTarget(null);
    setBanReason('');
    setBanDurationKey('forever');
    setBanCustomDate('');
    setBanPreflightLoading(false);
  }

  async function openBanModal(item) {
    setBanReason('');
    setBanDurationKey('forever');
    setBanCustomDate('');
    setBanTarget(item);
    setBanPreflightLoading(true);
    try {
      const fresh = await apiSuperAdminGetUser(token, item.id);
      setBanTarget(fresh);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
      closeBanModal();
    } finally {
      setBanPreflightLoading(false);
    }
  }

  async function submitBan() {
    if (!banTarget || !banReason.trim()) {
      Alert.alert('Ошибка', 'Укажите причину бана');
      return;
    }
    if (banDurationKey === 'custom' && !banCustomDate.trim()) {
      Alert.alert('Ошибка', 'Укажите дату окончания бана');
      return;
    }
    const expiresIso = computeExpiresIsoFromDuration(banDurationKey, banCustomDate);
    if (expiresIso === null) {
      Alert.alert(
        'Ошибка',
        'Некорректная дата. Пример: 2026-12-31 или 2026-12-31T18:00:00',
      );
      return;
    }
    const payload = { reason: banReason.trim() };
    if (expiresIso !== undefined) {
      payload.expiresAt = expiresIso;
    }
    setBanSubmitting(true);
    try {
      await apiSuperAdminBan(token, banTarget.id, payload);
      closeBanModal();
      await loadUsers();
      await loadBanned();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setBanSubmitting(false);
    }
  }

  function confirmDelete(u) {
    if (u.id === user?.id) {
      Alert.alert('Нельзя удалить самого себя');
      return;
    }
    Alert.alert('Удалить пользователя?', `${u.name} (${u.email})`, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiSuperAdminDeleteUser(token, u.id);
            await loadUsers();
            await loadBanned();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          }
        },
      },
    ]);
  }

  async function onUnban(u) {
    try {
      await apiSuperAdminUnban(token, u.id);
      await loadBanned();
      await loadUsers();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  function closeCreateUserModal() {
    setCreateUserOpen(false);
    setCreateUserName('');
    setCreateUserEmail('');
    setCreateUserPassword('');
    setCreateUserRole('MEMBER');
    setCreateUserStatus('PENDING');
  }

  async function onCreateUser() {
    if (!createUserName.trim() || !createUserEmail.trim() || !createUserPassword) {
      Alert.alert('Заполните имя, email и пароль');
      return;
    }
    try {
      await apiSuperAdminCreateUser(token, {
        name: createUserName.trim(),
        email: createUserEmail.trim(),
        password: createUserPassword,
        role: createUserRole,
        status: createUserStatus,
      });
      closeCreateUserModal();
      await loadUsers();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  function closeCreateModModal() {
    setCreateModOpen(false);
    setNewModEmail('');
    setNewModName('');
    setNewModPassword('');
  }

  async function onCreateModerator() {
    if (!newModEmail.trim() || !newModName.trim() || !newModPassword) {
      Alert.alert('Заполните email, имя и пароль');
      return;
    }
    try {
      await apiSuperAdminCreateModerator(token, {
        email: newModEmail.trim(),
        name: newModName.trim(),
        password: newModPassword,
      });
      closeCreateModModal();
      await loadModerators();
      await loadUsers();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  async function onCreateGroup() {
    if (!newGroupName.trim()) return;
    try {
      await apiCreateGroup(token, { name: newGroupName.trim(), description: newGroupDesc.trim() || null });
      setCreateGroupOpen(false);
      setNewGroupName('');
      setNewGroupDesc('');
      await loadGroups();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  async function onSaveEditGroup() {
    if (!editGroup) return;
    try {
      await apiPatchGroup(token, editGroup.id, {
        name: editName.trim(),
        description: editDesc.trim() || null,
      });
      setEditGroup(null);
      await loadGroups();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  function confirmDeleteGroup(g) {
    Alert.alert('Удалить группу?', g.name, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiDeleteGroup(token, g.id);
            await loadGroups();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          }
        },
      },
    ]);
  }

  if (user?.role !== 'SUPER_ADMIN') {
    return (
      <View style={styles.denied}>
        <Text style={styles.deniedText}>Доступ только для SUPER_ADMIN</Text>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[styles.tab, tab === t.key && styles.tabActive]}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'users' ? (
        <View style={styles.flex}>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              placeholder="Поиск по имени или email"
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={loadUsers}
            />
            <Button title="Найти" onPress={loadUsers} />
            <Button title="Создать пользователя" variant="secondary" onPress={() => setCreateUserOpen(true)} />
          </View>
          {usersLoading ? (
            <ActivityIndicator style={styles.centered} />
          ) : (
            <FlatList
              data={users}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.list}
              ListEmptyComponent={<Text style={styles.muted}>Нет пользователей</Text>}
              renderItem={({ item }) => {
                const isOtherSuper = item.role === 'SUPER_ADMIN' && item.id !== user?.id;
                return (
                  <Card>
                    <Text style={styles.rowTitle}>{item.name}</Text>
                    <Text style={styles.rowMeta}>{item.email}</Text>
                    <Text style={styles.rowMetaSmall}>
                      {item.role} · {item.status}
                    </Text>
                    <View style={styles.rowBtns}>
                      <Button
                        title="Роль"
                        variant="secondary"
                        onPress={() => !isOtherSuper && setRoleTarget(item)}
                        disabled={isOtherSuper}
                      />
                      <Button title="Бан" variant="secondary" onPress={() => openBanModal(item)} />
                      <Button
                        title="Удалить"
                        variant="secondary"
                        onPress={() => confirmDelete(item)}
                        disabled={item.id === user?.id}
                      />
                    </View>
                  </Card>
                );
              }}
            />
          )}
        </View>
      ) : null}

      {tab === 'moderators' ? (
        <View style={styles.flex}>
          <View style={styles.searchRow}>
            <Button title="Обновить список" variant="secondary" onPress={loadModerators} />
            <Button title="Создать модератора" onPress={() => setCreateModOpen(true)} />
          </View>
          {moderatorsLoading ? (
            <ActivityIndicator style={styles.centered} />
          ) : (
            <FlatList
              data={moderators}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.list}
              ListEmptyComponent={<Text style={styles.muted}>Нет модераторов</Text>}
              renderItem={({ item }) => (
                <Card>
                  <Text style={styles.rowTitle}>{item.name}</Text>
                  <Text style={styles.rowMeta}>{item.email}</Text>
                  <Text style={styles.rowMetaSmall}>
                    {item.status} · создан {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                  </Text>
                  <View style={styles.rowBtns}>
                    <Button
                      title="Удалить"
                      variant="secondary"
                      onPress={() => {
                        Alert.alert('Удалить модератора?', `${item.name} (${item.email})`, [
                          { text: 'Отмена', style: 'cancel' },
                          {
                            text: 'Удалить',
                            style: 'destructive',
                            onPress: async () => {
                              try {
                                await apiSuperAdminDeleteModerator(token, item.id);
                                await loadModerators();
                                await loadUsers();
                              } catch (e) {
                                Alert.alert('Ошибка', e.message || String(e));
                              }
                            },
                          },
                        ]);
                      }}
                    />
                  </View>
                </Card>
              )}
            />
          )}
        </View>
      ) : null}

      {tab === 'banned' ? (
        bannedLoading ? (
          <ActivityIndicator style={styles.centered} />
        ) : (
          <FlatList
            data={banned}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.muted}>Нет забаненных</Text>}
            renderItem={({ item }) => {
              const lastBan = item.bansReceived?.[0];
              return (
                <Card>
                  <Text style={styles.rowTitle}>{item.name}</Text>
                  <Text style={styles.rowMeta}>{item.email}</Text>
                  {lastBan?.reason ? (
                    <Text style={styles.rowMetaSmall}>Причина: {lastBan.reason}</Text>
                  ) : null}
                  {lastBan ? (
                    <Text style={styles.rowMetaSmall}>
                      Окончание бана: {formatBanExpires(lastBan.expiresAt)}
                    </Text>
                  ) : null}
                  <View style={styles.rowBtns}>
                    <Button title="Разбанить" onPress={() => onUnban(item)} />
                  </View>
                </Card>
              );
            }}
          />
        )
      ) : null}

      {tab === 'groups' ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Button title="Создать группу" onPress={() => setCreateGroupOpen(true)} />
          {groupsLoading ? (
            <ActivityIndicator style={styles.centered} />
          ) : (
            groups.map((g) => (
              <Card key={g.id}>
                <Text style={styles.rowTitle}>{g.name}</Text>
                <Text style={styles.rowMeta}>Участников: {g._count?.members ?? '—'}</Text>
                {g.creator ? (
                  <Text style={styles.rowMetaSmall}>Создатель: {g.creator.name || g.creator.email}</Text>
                ) : null}
                <View style={styles.rowBtns}>
                  <Button
                    title="Редактировать"
                    variant="secondary"
                    onPress={() => {
                      setEditGroup(g);
                      setEditName(g.name);
                      setEditDesc(g.description || '');
                    }}
                  />
                  <Button title="Удалить" variant="secondary" onPress={() => confirmDeleteGroup(g)} />
                </View>
              </Card>
            ))
          )}
          {!groupsLoading && groups.length === 0 ? <Text style={styles.muted}>Нет групп</Text> : null}
        </ScrollView>
      ) : null}

      {tab === 'rules' ? (
        <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          {rulesLoading ? (
            <ActivityIndicator style={styles.centered} />
          ) : (
            <Card>
              <Text style={styles.rowTitle}>Текст правил</Text>
              <Text style={styles.rowMetaSmall}>
                Каждая непустая строка отображается как отдельный пункт на экране «Правила».
              </Text>
              {rulesUpdatedAt ? (
                <Text style={styles.rowMetaSmall}>
                  Последнее сохранение:{' '}
                  {new Date(rulesUpdatedAt).toLocaleString('ru-RU', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              ) : null}
              <TextInput
                style={styles.rulesInput}
                multiline
                textAlignVertical="top"
                placeholder="Введите правила…"
                value={rulesText}
                onChangeText={setRulesText}
                editable={!rulesSaving}
              />
              <Button
                title={rulesSaving ? 'Сохранение…' : 'Сохранить правила'}
                onPress={async () => {
                  setRulesSaving(true);
                  try {
                    const data = await apiPutRules(token, { content: rulesText });
                    setRulesText(typeof data?.content === 'string' ? data.content : rulesText);
                    setRulesUpdatedAt(data?.updatedAt ?? null);
                  } catch (e) {
                    Alert.alert('Ошибка', e.message || String(e));
                  } finally {
                    setRulesSaving(false);
                  }
                }}
                disabled={rulesSaving}
              />
            </Card>
          )}
        </ScrollView>
      ) : null}

      <Modal visible={createUserOpen} transparent animationType="fade">
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Создать пользователя</Text>
              <TextInput
                style={styles.input}
                placeholder="Имя"
                value={createUserName}
                onChangeText={setCreateUserName}
              />
              <TextInput
                style={styles.input}
                placeholder="Email"
                autoCapitalize="none"
                keyboardType="email-address"
                value={createUserEmail}
                onChangeText={setCreateUserEmail}
              />
              <TextInput
                style={styles.input}
                placeholder="Пароль"
                secureTextEntry
                value={createUserPassword}
                onChangeText={setCreateUserPassword}
              />
              <Text style={styles.fieldLabel}>Роль</Text>
              <View style={styles.roleChips}>
                {CREATE_USER_ROLES.map((r) => (
                  <Pressable
                    key={r}
                    style={[styles.roleChip, createUserRole === r && styles.roleChipActive]}
                    onPress={() => setCreateUserRole(r)}
                  >
                    <Text style={[styles.roleChipText, createUserRole === r && styles.roleChipTextActive]}>{r}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.fieldLabel}>Статус</Text>
              <View style={styles.roleChips}>
                {CREATE_USER_STATUSES.map((s) => (
                  <Pressable
                    key={s}
                    style={[styles.roleChip, createUserStatus === s && styles.roleChipActive]}
                    onPress={() => setCreateUserStatus(s)}
                  >
                    <Text style={[styles.roleChipText, createUserStatus === s && styles.roleChipTextActive]}>{s}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.rowBtns}>
                <Button title="Отмена" variant="secondary" onPress={closeCreateUserModal} />
                <Button title="Создать" onPress={onCreateUser} />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={createModOpen} transparent animationType="fade">
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Новый модератор</Text>
              <Text style={styles.rowMetaSmall}>
                Модератор сразу получает статус APPROVED и может входить в систему. GOD через этот экран не создаётся.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Имя"
                value={newModName}
                onChangeText={setNewModName}
              />
              <TextInput
                style={styles.input}
                placeholder="Email"
                autoCapitalize="none"
                keyboardType="email-address"
                value={newModEmail}
                onChangeText={setNewModEmail}
              />
              <TextInput
                style={styles.input}
                placeholder="Пароль"
                secureTextEntry
                value={newModPassword}
                onChangeText={setNewModPassword}
              />
              <View style={styles.rowBtns}>
                <Button title="Отмена" variant="secondary" onPress={closeCreateModModal} />
                <Button title="Создать" onPress={onCreateModerator} />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={!!roleTarget} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Смена роли</Text>
            <Text style={styles.rowMeta}>{roleTarget?.name}</Text>
            <View style={styles.roleChips}>
              {PATCH_ROLE_ROLES.map((r) => (
                <Pressable key={r} style={styles.roleChip} onPress={() => applyRole(r)}>
                  <Text style={styles.roleChipText}>{r}</Text>
                </Pressable>
              ))}
            </View>
            <Button title="Отмена" variant="secondary" onPress={() => setRoleTarget(null)} />
          </View>
        </View>
      </Modal>

      <Modal visible={!!banTarget} transparent animationType="fade">
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Забанить</Text>
              <Text style={styles.rowMeta}>{banTarget?.name}</Text>
              {banPreflightLoading ? (
                <ActivityIndicator style={{ marginVertical: 12 }} color="#2563eb" />
              ) : null}
              <Text style={styles.fieldLabel}>Причина бана</Text>
              <TextInput
                style={styles.input}
                placeholder="Обязательно"
                value={banReason}
                onChangeText={setBanReason}
                editable={!banPreflightLoading}
              />
              <Text style={styles.fieldLabel}>Срок бана</Text>
              <View style={styles.roleChips}>
                {BAN_DURATION_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.key}
                    style={[styles.roleChip, banDurationKey === opt.key && styles.roleChipActive]}
                    onPress={() => setBanDurationKey(opt.key)}
                    disabled={banPreflightLoading}
                  >
                    <Text
                      style={[
                        styles.roleChipText,
                        banDurationKey === opt.key && styles.roleChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {banDurationKey === 'custom' ? (
                <>
                  <Text style={styles.fieldLabel}>Дата окончания</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Например: 2026-12-31 или 2026-12-31T18:00:00"
                    value={banCustomDate}
                    onChangeText={setBanCustomDate}
                    autoCapitalize="none"
                    editable={!banPreflightLoading}
                  />
                </>
              ) : null}
              <View style={styles.rowBtns}>
                <Button
                  title="Отмена"
                  variant="secondary"
                  onPress={closeBanModal}
                  disabled={banSubmitting || banPreflightLoading}
                />
                <Button
                  title="Забанить"
                  onPress={submitBan}
                  disabled={banSubmitting || banPreflightLoading}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={createGroupOpen} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Новая группа</Text>
            <TextInput style={styles.input} placeholder="Название" value={newGroupName} onChangeText={setNewGroupName} />
            <TextInput
              style={styles.input}
              placeholder="Описание"
              value={newGroupDesc}
              onChangeText={setNewGroupDesc}
            />
            <View style={styles.rowBtns}>
              <Button title="Отмена" variant="secondary" onPress={() => setCreateGroupOpen(false)} />
              <Button title="Создать" onPress={onCreateGroup} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!editGroup} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Редактировать группу</Text>
            <TextInput style={styles.input} value={editName} onChangeText={setEditName} />
            <TextInput style={styles.input} value={editDesc} onChangeText={setEditDesc} />
            <View style={styles.rowBtns}>
              <Button title="Отмена" variant="secondary" onPress={() => setEditGroup(null)} />
              <Button title="Сохранить" onPress={onSaveEditGroup} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  denied: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 24,
  },
  deniedText: { fontSize: 16, color: '#64748b', textAlign: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', backgroundColor: '#fff' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', paddingHorizontal: 4 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#2563eb' },
  tabText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  tabTextActive: { color: '#2563eb', fontWeight: '600' },
  searchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12, alignItems: 'center', backgroundColor: '#fff' },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
    fontSize: 15,
    backgroundColor: '#fff',
  },
  list: { padding: 16, paddingBottom: 32 },
  centered: { marginVertical: 24 },
  rowTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  rowMeta: { fontSize: 14, color: '#64748b', marginTop: 4 },
  rowMetaSmall: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
  rowBtns: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  muted: { textAlign: 'center', color: '#94a3b8', marginTop: 24 },
  roleChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 16 },
  roleChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#e2e8f0',
    borderRadius: 10,
  },
  roleChipActive: { backgroundColor: '#2563eb' },
  roleChipText: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  roleChipTextActive: { color: '#fff' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  modalScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, color: '#0f172a' },
  rulesInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    marginBottom: 12,
    fontSize: 15,
    backgroundColor: '#fff',
    minHeight: 220,
    color: '#0f172a',
  },
});
