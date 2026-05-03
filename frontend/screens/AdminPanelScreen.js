/**
 * Админ-панель: заявки, мои группы, разделы выбранной группы.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useAuth } from '../context/AuthContext';
import {
  apiAddGroupMember,
  apiCreateGroup,
  apiCreateSection,
  apiDeleteGroup,
  apiDeleteSection,
  apiGetGroup,
  apiGetGroupPermissions,
  apiGetGroups,
  apiGetGroupsForMember,
  apiGetPendingUsers,
  apiGetSectionsByGroup,
  apiReorderSections,
  apiPatchGroup,
  apiPatchGroupMemberRole,
  apiProcessApplication,
  apiSuperAdminUsers,
  apiRemoveGroupMember,
  apiUpdateSection,
} from '../services/api';
import { loadMergedProfilesFromMyGroups } from '../services/loadMergedProfilesFromMyGroups';

const TABS = [
  { key: 'applications', label: 'Заявки' },
  { key: 'groups', label: 'Мои группы' },
  { key: 'sections', label: 'Разделы' },
];

export default function AdminPanelScreen() {
  const { token, user } = useAuth();
  const [tab, setTab] = useState('applications');

  /* Заявки */
  const [pending, setPending] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(false);

  /* Группы */
  const [groups, setGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [editGroup, setEditGroup] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  /* Разделы — группы из /groups/member с canModerateContent */
  const [sectionEligibleGroups, setSectionEligibleGroups] = useState([]);
  const [sectionGroupsLoading, setSectionGroupsLoading] = useState(false);
  const [sectionGroupId, setSectionGroupId] = useState(null);
  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [sectionsReordering, setSectionsReordering] = useState(false);
  const sectionReorderBusyRef = useRef(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionType, setNewSectionType] = useState('TEXT');
  const [sectionEdit, setSectionEdit] = useState(null);
  const [sectionEditTitle, setSectionEditTitle] = useState('');
  const [sectionEditText, setSectionEditText] = useState('');
  const [sectionEditGalleryText, setSectionEditGalleryText] = useState('');
  const [sectionEditProfileShowEmail, setSectionEditProfileShowEmail] = useState(true);
  const [sectionEditProfileShowBio, setSectionEditProfileShowBio] = useState(true);
  const [sectionEditProfileShowInterests, setSectionEditProfileShowInterests] = useState(true);
  const [sectionEditCustomJson, setSectionEditCustomJson] = useState('{}');

  /* Участники группы (модалка) */
  const [membersModalGroupId, setMembersModalGroupId] = useState(null);
  const [membersModalDetail, setMembersModalDetail] = useState(null);
  const [membersModalLoading, setMembersModalLoading] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMemberSearch, setAddMemberSearch] = useState('');
  const [approvedUsersCache, setApprovedUsersCache] = useState([]);
  const [approvedUsersLoading, setApprovedUsersLoading] = useState(false);

  const myGroups = groups.filter((g) => g.creator?.id === user?.id);

  const loadPending = useCallback(async () => {
    setPendingLoading(true);
    try {
      const data = await apiGetPendingUsers(token);
      setPending(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setPendingLoading(false);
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

  const loadSectionEligibleGroups = useCallback(async () => {
    if (!user?.id) {
      setSectionEligibleGroups([]);
      return;
    }
    setSectionGroupsLoading(true);
    try {
      const list = await apiGetGroupsForMember(token, user.id);
      const memberGroups = Array.isArray(list) ? list : [];
      const withPerms = await Promise.all(
        memberGroups.map(async (g) => {
          try {
            const p = await apiGetGroupPermissions(token, g.id);
            return { group: g, canModerate: p?.canModerateContent === true };
          } catch {
            return { group: g, canModerate: false };
          }
        }),
      );
      setSectionEligibleGroups(withPerms.filter((x) => x.canModerate).map((x) => x.group));
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
      setSectionEligibleGroups([]);
    } finally {
      setSectionGroupsLoading(false);
    }
  }, [token, user?.id]);

  const loadSections = useCallback(async () => {
    if (sectionGroupId == null) {
      setSections([]);
      return;
    }
    setSectionsLoading(true);
    try {
      const data = await apiGetSectionsByGroup(token, sectionGroupId);
      setSections(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setSectionsLoading(false);
    }
  }, [token, sectionGroupId]);

  const sortedSections = useMemo(() => {
    const list = Array.isArray(sections) ? [...sections] : [];
    list.sort((a, b) => {
      const ao = a.orderIndex ?? 0;
      const bo = b.orderIndex ?? 0;
      if (ao !== bo) return ao - bo;
      return (a.id ?? 0) - (b.id ?? 0);
    });
    return list;
  }, [sections]);

  const onReorderSection = useCallback(
    async (fromIndex, delta) => {
      if (sectionGroupId == null || sectionReorderBusyRef.current) return;
      const ordered = [...sortedSections];
      const toIndex = fromIndex + delta;
      if (toIndex < 0 || toIndex >= ordered.length) return;
      const tmp = ordered[fromIndex];
      ordered[fromIndex] = ordered[toIndex];
      ordered[toIndex] = tmp;

      sectionReorderBusyRef.current = true;
      setSectionsReordering(true);
      try {
        const updated = await apiReorderSections(token, sectionGroupId, {
          orders: ordered.map((s, i) => ({ id: s.id, orderIndex: i })),
        });
        setSections(Array.isArray(updated) ? updated : []);
      } catch (e) {
        Alert.alert('Ошибка', e.message || String(e));
      } finally {
        sectionReorderBusyRef.current = false;
        setSectionsReordering(false);
      }
    },
    [sectionGroupId, sortedSections, token],
  );

  const addMemberCandidates = useMemo(() => {
    const memberIds = new Set((membersModalDetail?.members || []).map((m) => m.user?.id).filter(Boolean));
    const q = addMemberSearch.trim().toLowerCase();
    return approvedUsersCache.filter(
      (u) =>
        !memberIds.has(u.id) &&
        (!q ||
          (u.name && u.name.toLowerCase().includes(q)) ||
          (u.email && u.email.toLowerCase().includes(q))),
    );
  }, [approvedUsersCache, membersModalDetail, addMemberSearch]);

  useFocusEffect(
    useCallback(() => {
      loadPending();
      loadGroups();
      loadSectionEligibleGroups();
    }, [loadPending, loadGroups, loadSectionEligibleGroups]),
  );

  React.useEffect(() => {
    loadSections();
  }, [loadSections]);

  React.useEffect(() => {
    if (
      sectionGroupId != null &&
      !sectionEligibleGroups.some((g) => g.id === sectionGroupId)
    ) {
      setSectionGroupId(null);
    }
  }, [sectionEligibleGroups, sectionGroupId]);

  function confirmRemoveMember(groupId, u) {
    Alert.alert('Исключить из группы?', `${u.name} (${u.email})`, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Исключить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRemoveGroupMember(token, groupId, u.id);
            await refreshMembersModalDetail(groupId);
            await loadGroups();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          }
        },
      },
    ]);
  }

  async function refreshMembersModalDetail(groupId) {
    try {
      const detail = await apiGetGroup(token, groupId);
      setMembersModalDetail(detail);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  async function onOpenMembersModal(g) {
    setMembersModalGroupId(g.id);
    setMembersModalDetail(null);
    setMembersModalLoading(true);
    try {
      const detail = await apiGetGroup(token, g.id);
      setMembersModalDetail(detail);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
      setMembersModalGroupId(null);
    } finally {
      setMembersModalLoading(false);
    }
  }

  function onCloseMembersModal() {
    setMembersModalGroupId(null);
    setMembersModalDetail(null);
    setAddMemberOpen(false);
    setAddMemberSearch('');
  }

  async function onOpenAddMember() {
    setAddMemberOpen(true);
    setAddMemberSearch('');
    setApprovedUsersLoading(true);
    try {
      let users = [];
      if (user?.role === 'SUPER_ADMIN') {
        /* Полный каталог одобренных — только у супер-админа; отдельный защищённый API */
        const data = await apiSuperAdminUsers(token, { status: 'APPROVED' });
        const list = Array.isArray(data) ? data : [];
        users = list.filter((u) => u && u.status === 'APPROVED');
      } else {
        /* Без глобального списка профилей: кандидаты только из «пересечения» групп модератора */
        const profiles = await loadMergedProfilesFromMyGroups(token, user.id);
        const seen = new Set();
        for (const p of profiles) {
          const u = p.user;
          if (u && u.status === 'APPROVED' && !seen.has(u.id)) {
            seen.add(u.id);
            users.push(u);
          }
        }
      }
      users.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
      setApprovedUsersCache(users);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setApprovedUsersLoading(false);
    }
  }

  async function onPickUserToAdd(u) {
    if (!membersModalGroupId) return;
    const memberIds = new Set(
      (membersModalDetail?.members || []).map((m) => m.user?.id).filter(Boolean),
    );
    if (memberIds.has(u.id)) {
      Alert.alert('Уже в группе');
      return;
    }
    try {
      await apiAddGroupMember(token, membersModalGroupId, u.id);
      setAddMemberOpen(false);
      setAddMemberSearch('');
      await refreshMembersModalDetail(membersModalGroupId);
      await loadGroups();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  async function onToggleModerator(groupId, memberUserId, currentlyModerator) {
    try {
      await apiPatchGroupMemberRole(token, groupId, memberUserId, {
        roleInGroup: currentlyModerator ? 'MEMBER' : 'MODERATOR',
      });
      await refreshMembersModalDetail(groupId);
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  async function decideApplication(id, action) {
    try {
      await apiProcessApplication(token, id, action);
      await loadPending();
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
      await loadSectionEligibleGroups();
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
      await loadSectionEligibleGroups();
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
            if (sectionGroupId === g.id) setSectionGroupId(null);
            await loadGroups();
            await loadSectionEligibleGroups();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          }
        },
      },
    ]);
  }

  function galleryUrlsFromContentJson(cj) {
    if (!cj?.images || !Array.isArray(cj.images)) return [];
    return cj.images.map((item) => (typeof item === 'string' ? item : item?.url)).filter(Boolean);
  }

  function closeSectionEditModal() {
    setSectionEdit(null);
    setSectionEditTitle('');
    setSectionEditText('');
    setSectionEditGalleryText('');
    setSectionEditProfileShowEmail(true);
    setSectionEditProfileShowBio(true);
    setSectionEditProfileShowInterests(true);
    setSectionEditCustomJson('{}');
  }

  function openSectionEdit(s) {
    setSectionEdit(s);
    setSectionEditTitle(s.title || '');
    setSectionEditText('');
    setSectionEditGalleryText('');
    setSectionEditCustomJson('{}');
    setSectionEditProfileShowEmail(true);
    setSectionEditProfileShowBio(true);
    setSectionEditProfileShowInterests(true);

    const cj = s.contentJson;
    if (s.type === 'TEXT') {
      if (typeof cj === 'string') setSectionEditText(cj);
      else if (cj != null && typeof cj.text === 'string') setSectionEditText(cj.text);
    } else if (s.type === 'GALLERY') {
      setSectionEditGalleryText(galleryUrlsFromContentJson(cj).join('\n'));
    } else if (s.type === 'PROFILES') {
      const st = cj?.settings && typeof cj.settings === 'object' ? cj.settings : {};
      setSectionEditProfileShowEmail(st.showEmail !== false);
      setSectionEditProfileShowBio(st.showBio !== false);
      setSectionEditProfileShowInterests(st.showInterests !== false);
    } else if (s.type === 'CUSTOM') {
      try {
        setSectionEditCustomJson(cj == null ? '{}' : JSON.stringify(cj, null, 2));
      } catch {
        setSectionEditCustomJson('{}');
      }
    }
  }

  async function onSaveSection() {
    if (!sectionEdit || !sectionEditTitle.trim()) return;

    const rawCj = sectionEdit.contentJson;
    const prev =
      rawCj && typeof rawCj === 'object' && !Array.isArray(rawCj) ? { ...rawCj } : {};
    let contentJson;

    try {
      if (sectionEdit.type === 'TEXT') {
        contentJson = { ...prev, text: sectionEditText };
      } else if (sectionEdit.type === 'GALLERY') {
        const images = sectionEditGalleryText
          .split(/\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        contentJson = { ...prev, images };
      } else if (sectionEdit.type === 'PROFILES') {
        contentJson = {
          ...prev,
          settings: {
            ...(typeof prev.settings === 'object' && prev.settings ? prev.settings : {}),
            showEmail: sectionEditProfileShowEmail,
            showBio: sectionEditProfileShowBio,
            showInterests: sectionEditProfileShowInterests,
          },
        };
      } else if (sectionEdit.type === 'CUSTOM') {
        contentJson = JSON.parse(sectionEditCustomJson);
      } else {
        contentJson = prev;
      }
    } catch {
      Alert.alert('Ошибка', 'Некорректный JSON в поле контента');
      return;
    }

    try {
      await apiUpdateSection(token, sectionEdit.id, {
        title: sectionEditTitle.trim(),
        contentJson,
      });
      closeSectionEditModal();
      await loadSections();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  async function onAddSection() {
    if (sectionGroupId == null || !newSectionTitle.trim()) return;
    try {
      await apiCreateSection(token, sectionGroupId, {
        title: newSectionTitle.trim(),
        type: newSectionType,
      });
      setNewSectionTitle('');
      await loadSections();
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    }
  }

  function confirmDeleteSection(s) {
    Alert.alert('Удалить раздел?', s.title, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiDeleteSection(token, s.id);
            await loadSections();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          }
        },
      },
    ]);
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
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'applications' ? (
        pendingLoading ? (
          <ActivityIndicator style={styles.centered} />
        ) : (
          <FlatList
            data={pending}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.muted}>Нет заявок</Text>}
            renderItem={({ item }) => (
              <Card>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowMeta}>{item.email}</Text>
                <View style={styles.rowBtns}>
                  <Button title="Одобрить" onPress={() => decideApplication(item.id, 'approve')} />
                  <Button title="Отклонить" variant="secondary" onPress={() => decideApplication(item.id, 'reject')} />
                </View>
              </Card>
            )}
          />
        )
      ) : null}

      {tab === 'groups' ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Button title="Создать группу" onPress={() => setCreateGroupOpen(true)} />
          {groupsLoading ? (
            <ActivityIndicator style={styles.centered} />
          ) : (
            myGroups.map((g) => (
              <Card key={g.id}>
                <Pressable
                  onPress={() => onOpenMembersModal(g)}
                  style={({ pressed }) => [styles.groupCardTap, pressed && styles.groupCardTapPressed]}
                >
                  <Text style={styles.rowTitle}>{g.name}</Text>
                  <Text style={styles.rowMeta}>
                    Участников: {g._count?.members ?? '—'} · нажмите для управления
                  </Text>
                </Pressable>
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
          {!groupsLoading && myGroups.length === 0 ? (
            <Text style={styles.muted}>Вы ещё не создали групп</Text>
          ) : null}
        </ScrollView>
      ) : null}

      {tab === 'sections' ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Text style={styles.sectionHint}>
            Группы, где у вас есть право управлять контентом (супер-админ, создатель или модератор группы):
          </Text>
          {sectionGroupsLoading ? (
            <ActivityIndicator style={styles.centered} />
          ) : (
            <>
              {sectionEligibleGroups.map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => setSectionGroupId(g.id)}
                  style={[styles.groupPick, sectionGroupId === g.id && styles.groupPickActive]}
                >
                  <Text style={styles.rowTitle}>{g.name}</Text>
                </Pressable>
              ))}
              {!sectionEligibleGroups.length ? (
                <Text style={styles.muted}>Нет таких групп — вступите в группу или получите роль модератора</Text>
              ) : null}
            </>
          )}
          {sectionGroupId != null ? (
            <>
              <Text style={styles.sectionHint}>Новый раздел</Text>
              <TextInput
                style={styles.input}
                placeholder="Заголовок"
                value={newSectionTitle}
                onChangeText={setNewSectionTitle}
              />
              <View style={styles.typeRow}>
                {['TEXT', 'GALLERY', 'PROFILES', 'CUSTOM'].map((tp) => (
                  <Pressable
                    key={tp}
                    onPress={() => setNewSectionType(tp)}
                    style={[styles.typeChip, newSectionType === tp && styles.typeChipActive]}
                  >
                    <Text style={styles.typeChipText}>{tp}</Text>
                  </Pressable>
                ))}
              </View>
              <Button title="Добавить раздел" onPress={onAddSection} />
              {sectionsLoading ? (
                <ActivityIndicator style={styles.centered} />
              ) : (
                sortedSections.map((s, index) => (
                  <Card key={s.id}>
                    <Text style={styles.rowTitle}>{s.title}</Text>
                    <Text style={styles.rowMeta}>
                      {s.type} · порядок {s.orderIndex}
                    </Text>
                    <View style={styles.rowBtns}>
                      <Button
                        title="Вверх"
                        variant="secondary"
                        disabled={sectionsReordering || index === 0}
                        onPress={() => onReorderSection(index, -1)}
                      />
                      <Button
                        title="Вниз"
                        variant="secondary"
                        disabled={sectionsReordering || index === sortedSections.length - 1}
                        onPress={() => onReorderSection(index, 1)}
                      />
                      <Button title="Редактировать" variant="secondary" onPress={() => openSectionEdit(s)} />
                      <Button title="Удалить" variant="secondary" onPress={() => confirmDeleteSection(s)} />
                    </View>
                  </Card>
                ))
              )}
            </>
          ) : null}
        </ScrollView>
      ) : null}

      <Modal
        visible={membersModalGroupId != null}
        animationType="slide"
        onRequestClose={onCloseMembersModal}
      >
        <View style={styles.membersModalRoot}>
          <View style={styles.membersModalHeader}>
            <Text style={styles.membersModalTitle} numberOfLines={1}>
              {membersModalDetail?.name || 'Участники'}
            </Text>
            <Button title="Закрыть" variant="secondary" onPress={onCloseMembersModal} />
          </View>
          {membersModalLoading ? (
            <ActivityIndicator style={styles.centered} size="large" />
          ) : (
            <ScrollView contentContainerStyle={styles.membersModalScroll} keyboardShouldPersistTaps="handled">
              <Button title="Добавить участника" onPress={onOpenAddMember} />
              <Text style={styles.sectionHint}>Текущие участники</Text>
              {(membersModalDetail?.members || []).length === 0 ? (
                <Text style={styles.muted}>Нет участников</Text>
              ) : null}
              {(membersModalDetail?.members || []).map((m) => {
                const u = m.user;
                if (!u) return null;
                const isModerator = m.roleInGroup === 'MODERATOR';
                const gid = membersModalGroupId;
                return (
                  <Card key={m.id}>
                    <Text style={styles.rowTitle}>{u.name}</Text>
                    <Text style={styles.rowMeta}>{u.email}</Text>
                    <Text style={styles.rowMetaSmall}>Роль в группе: {m.roleInGroup}</Text>
                    <View style={styles.rowBtns}>
                      <Button
                        title={isModerator ? 'Убрать модератора' : 'Назначить модератором'}
                        variant="secondary"
                        onPress={() => onToggleModerator(gid, u.id, isModerator)}
                      />
                      <Button
                        title="Исключить из группы"
                        variant="secondary"
                        onPress={() => confirmRemoveMember(gid, u)}
                      />
                    </View>
                  </Card>
                );
              })}
            </ScrollView>
          )}
        </View>
      </Modal>

      <Modal visible={addMemberOpen} transparent animationType="fade" onRequestClose={() => setAddMemberOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.addMemberModalCard}>
            <Text style={styles.modalTitle}>Добавить участника</Text>
            <Text style={styles.rowMetaSmall}>
              Поиск среди одобренных пользователей с анкетой (список из анкет)
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Email или имя"
              value={addMemberSearch}
              onChangeText={setAddMemberSearch}
              autoCapitalize="none"
            />
            {approvedUsersLoading ? (
              <ActivityIndicator style={styles.centered} />
            ) : (
              <FlatList
                data={addMemberCandidates}
                keyExtractor={(item) => String(item.id)}
                style={styles.addMemberList}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  <Text style={styles.muted}>
                    {addMemberSearch.trim() ? 'Никого не найдено' : 'Все подходящие уже в группе или нет анкет'}
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    style={({ pressed }) => [styles.addMemberRow, pressed && styles.addMemberRowPressed]}
                    onPress={() => onPickUserToAdd(item)}
                  >
                    <Text style={styles.rowTitle}>{item.name}</Text>
                    <Text style={styles.rowMeta}>{item.email}</Text>
                  </Pressable>
                )}
              />
            )}
            <Button title="Назад" variant="secondary" onPress={() => setAddMemberOpen(false)} />
          </View>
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

      <Modal
        visible={!!sectionEdit}
        transparent
        animationType="fade"
        onRequestClose={closeSectionEditModal}
      >
        <View style={styles.modalBg}>
          <ScrollView
            style={styles.sectionEditScroll}
            contentContainerStyle={styles.sectionEditScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Раздел: {sectionEdit?.type ?? '—'}</Text>
              <Text style={styles.rowMetaSmall}>Название</Text>
              <TextInput
                style={styles.input}
                value={sectionEditTitle}
                onChangeText={setSectionEditTitle}
              />
              {sectionEdit?.type === 'TEXT' ? (
                <>
                  <Text style={styles.rowMetaSmall}>Текст (contentJson.text)</Text>
                  <TextInput
                    style={[styles.input, styles.inputMultiline]}
                    value={sectionEditText}
                    onChangeText={setSectionEditText}
                    multiline
                    textAlignVertical="top"
                    placeholder="Текст раздела"
                  />
                </>
              ) : null}
              {sectionEdit?.type === 'GALLERY' ? (
                <>
                  <Text style={styles.rowMetaSmall}>URL изображений (contentJson.images), по одному на строку</Text>
                  <TextInput
                    style={[styles.input, styles.inputMultiline]}
                    value={sectionEditGalleryText}
                    onChangeText={setSectionEditGalleryText}
                    multiline
                    textAlignVertical="top"
                    placeholder="https://…"
                  />
                </>
              ) : null}
              {sectionEdit?.type === 'PROFILES' ? (
                <>
                  <Text style={styles.rowMetaSmall}>Настройки отображения (contentJson.settings)</Text>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>Показывать email</Text>
                    <Switch value={sectionEditProfileShowEmail} onValueChange={setSectionEditProfileShowEmail} />
                  </View>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>Показывать «О себе»</Text>
                    <Switch value={sectionEditProfileShowBio} onValueChange={setSectionEditProfileShowBio} />
                  </View>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>Показывать интересы</Text>
                    <Switch value={sectionEditProfileShowInterests} onValueChange={setSectionEditProfileShowInterests} />
                  </View>
                </>
              ) : null}
              {sectionEdit?.type === 'CUSTOM' ? (
                <>
                  <Text style={styles.rowMetaSmall}>JSON контента</Text>
                  <TextInput
                    style={[styles.input, styles.inputMultiline, styles.inputMono]}
                    value={sectionEditCustomJson}
                    onChangeText={setSectionEditCustomJson}
                    multiline
                    textAlignVertical="top"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </>
              ) : null}
              <View style={styles.rowBtns}>
                <Button title="Отмена" variant="secondary" onPress={closeSectionEditModal} />
                <Button title="Сохранить" onPress={onSaveSection} />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', backgroundColor: '#fff' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#2563eb' },
  tabText: { fontSize: 13, color: '#64748b' },
  tabTextActive: { color: '#2563eb', fontWeight: '600' },
  list: { padding: 16, paddingBottom: 32 },
  centered: { marginVertical: 24 },
  rowTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  rowMeta: { fontSize: 14, color: '#64748b', marginTop: 4 },
  rowBtns: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  groupCardTap: { paddingVertical: 4, marginBottom: 4 },
  groupCardTapPressed: { opacity: 0.85 },
  rowMetaSmall: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
  membersModalRoot: { flex: 1, backgroundColor: '#f8fafc', paddingTop: 48, paddingHorizontal: 16 },
  membersModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  membersModalTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a', flex: 1 },
  membersModalScroll: { paddingBottom: 40 },
  addMemberModalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    maxHeight: '88%',
  },
  addMemberList: { maxHeight: 360, marginVertical: 12 },
  addMemberRow: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  addMemberRowPressed: { backgroundColor: '#e2e8f0' },
  sectionHint: { fontSize: 15, fontWeight: '600', marginBottom: 8, color: '#334155' },
  groupPick: {
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  groupPickActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
  },
  typeChipActive: { backgroundColor: '#2563eb' },
  typeChipText: { fontSize: 12, color: '#0f172a' },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, color: '#0f172a' },
  sectionEditScroll: { maxHeight: '100%' },
  sectionEditScrollContent: { flexGrow: 0 },
  inputMultiline: { minHeight: 120, marginTop: 4 },
  inputMono: { fontFamily: 'monospace', fontSize: 13 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    paddingVertical: 6,
  },
  switchLabel: { fontSize: 15, color: '#334155', flex: 1, marginRight: 12 },
});
