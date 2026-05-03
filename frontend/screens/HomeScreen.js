/**
 * Лента новостей выбранной группы; без выбора — список групп пользователя (участник).
 */
import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { Card } from '../components/Card';
import { Button } from '../components/Button';
import CitySelector from '../components/CitySelector';
import SecureImage from '../components/SecureImage';
import SecureText from '../components/SecureText';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiCreateNews,
  apiGetGroupPermissions,
  apiGetGroupsForMember,
  apiGetNews,
  apiGetSectionsByGroup,
  apiUploadNewsMedia,
} from '../services/api';

const FORBIDDEN_NEWS_MSG = 'У вас нет прав на создание новостей в этой группе';

function formatDate(iso) {
  if (!iso) return '—';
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

function isForbiddenError(e) {
  return e?.status === 403 || e?.response?.status === 403;
}

export default function HomeScreen() {
  useSecureScreen({ disableOnUnmount: false });

  const navigation = useNavigation();
  const { token, user, currentCity, selectedGroup, setSelectedGroup, clearSelectedGroup, refreshUnreadCount } =
    useAuth();
  const [items, setItems] = useState([]);
  const [sectionTabs, setSectionTabs] = useState([]);
  const [myGroups, setMyGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createGroupId, setCreateGroupId] = useState(null);
  const [createTitle, setCreateTitle] = useState('');
  const [createBody, setCreateBody] = useState('');
  const [createImage, setCreateImage] = useState(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [permLoading, setPermLoading] = useState(false);
  const [canModerateContent, setCanModerateContent] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={{ marginRight: 8 }}>
          <CitySelector compact />
        </View>
      ),
    });
  }, [navigation]);

  const load = useCallback(async () => {
    if (!user?.id) {
      setMyGroups([]);
      setItems([]);
      setSectionTabs([]);
      setPermLoading(false);
      setCanModerateContent(false);
      return;
    }
    const list = await apiGetGroupsForMember(token, user.id, { cityId: currentCity?.id });
    const groups = Array.isArray(list) ? list : [];
    setMyGroups(groups);

    let effectiveGroup = selectedGroup;
    if (selectedGroup && !groups.some((g) => g.id === selectedGroup.id)) {
      await clearSelectedGroup();
      effectiveGroup = null;
    }

    const gid = effectiveGroup?.id;
    if (gid == null) {
      setItems([]);
      setSectionTabs([]);
      setPermLoading(false);
      setCanModerateContent(false);
      return;
    }
    setPermLoading(true);
    try {
      const [newsData, sectionsData, perms] = await Promise.all([
        apiGetNews(token, { groupId: gid, cityId: currentCity?.id }),
        apiGetSectionsByGroup(token, gid),
        apiGetGroupPermissions(token, gid),
      ]);
      setItems(Array.isArray(newsData) ? newsData : []);
      setSectionTabs(Array.isArray(sectionsData) ? sectionsData : []);
      setCanModerateContent(perms?.canModerateContent === true);
    } catch {
      setItems([]);
      setSectionTabs([]);
      setCanModerateContent(false);
    } finally {
      setPermLoading(false);
    }
  }, [token, user?.id, selectedGroup, clearSelectedGroup, currentCity?.id]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
          refreshUnreadCount();
        } catch {
          if (!cancelled) {
            setItems([]);
            setMyGroups([]);
            setSectionTabs([]);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load, refreshUnreadCount]),
  );

  async function onRefresh() {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  async function onPickGroup(g) {
    await setSelectedGroup({ id: g.id, name: g.name });
  }

  function openCreateModal() {
    if (selectedGroup?.id == null) return;
    setCreateGroupId(selectedGroup.id);
    setCreateTitle('');
    setCreateBody('');
    setCreateImage(null);
    setCreateOpen(true);
  }

  async function pickNewsImage() {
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
    setCreateImage(res.assets[0]);
  }

  async function submitCreate() {
    const groupId = createGroupId;
    if (groupId == null) return;
    if (!createTitle.trim() || !createBody.trim()) return;
    setCreateBusy(true);
    try {
      const created = await apiCreateNews(token, {
        title: createTitle.trim(),
        content: createBody.trim(),
        groupId,
      });
      if (createImage) {
        const file = {
          uri: createImage.uri,
          type: createImage.mimeType || 'image/jpeg',
          name: createImage.fileName || 'news.jpg',
        };
        await apiUploadNewsMedia(token, created.id, file);
      }
      setCreateOpen(false);
      setCreateTitle('');
      setCreateBody('');
      setCreateImage(null);
      setCreateGroupId(null);
      await load();
    } catch (e) {
      if (isForbiddenError(e)) {
        Alert.alert('Ошибка', FORBIDDEN_NEWS_MSG);
      } else {
        Alert.alert('Ошибка', e.message || String(e));
      }
    } finally {
      setCreateBusy(false);
    }
  }

  function openNewsDetail(item) {
    const stackNav = navigation.getParent?.();
    if (stackNav) {
      stackNav.navigate('NewsDetail', { newsId: item.id, title: item.title });
    }
  }

  function openSection(s) {
    const stackNav = navigation.getParent?.();
    if (stackNav) {
      stackNav.navigate('SectionView', { sectionId: s.id, title: s.title });
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Загрузка…</Text>
      </View>
    );
  }

  if (selectedGroup == null) {
    return (
      <FlatList
        data={myGroups}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListHeaderComponent={
          <Text style={styles.pickerTitle}>Выберите группу, чтобы смотреть новости</Text>
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => onPickGroup(item)} style={({ pressed }) => [styles.groupRow, pressed && styles.pressed]}>
            <Card>
              <SecureText style={styles.groupName}>{item.name}</SecureText>
              {item.description ? <SecureText style={styles.groupDesc}>{item.description}</SecureText> : null}
            </Card>
          </Pressable>
        )}
        ListEmptyComponent={
          <SecureText style={styles.muted}>
            Вы не состоите ни в одной активной группе. Попросите модератора добавить вас или создайте группу (если есть права).
          </SecureText>
        }
      />
    );
  }

  const groupId = selectedGroup.id;

  return (
    <View style={styles.flex}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View>
            <View style={styles.newsHeader}>
              <View style={styles.newsHeaderTop}>
                <SecureText style={styles.currentGroupLabel}>Группа: {selectedGroup.name}</SecureText>
                {permLoading ? <ActivityIndicator size="small" color="#2563eb" accessibilityLabel="Загрузка прав" /> : null}
              </View>
              <Button title="Другая группа" variant="secondary" onPress={() => clearSelectedGroup()} />
            </View>
            {sectionTabs.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sectionTabsRow}
                style={styles.sectionTabsScroll}
              >
                {sectionTabs.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => openSection(s)}
                    style={({ pressed }) => [styles.sectionTabPill, pressed && styles.sectionTabPressed]}
                  >
                    <SecureText style={styles.sectionTabLabel} numberOfLines={1}>
                      {s.title}
                    </SecureText>
                    <SecureText style={styles.sectionTabType}>{s.type}</SecureText>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const firstImg = item.media?.find((m) => m.type === 'IMAGE') || item.media?.[0];
          return (
            <Pressable
              onPress={() => openNewsDetail(item)}
              style={({ pressed }) => [styles.newsRow, pressed && styles.pressed]}
            >
              <Card>
                <SecureText style={styles.itemTitle}>{item.title}</SecureText>
                <SecureText style={styles.meta}>
                  {formatDate(item.createdAt)} · {item.author?.name || '—'}
                </SecureText>
                {firstImg?.id ? (
                  <SecureImage mediaId={firstImg.id} style={styles.newsThumb} resizeMode="cover" />
                ) : null}
              </Card>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={styles.muted}>Пока нет новостей</Text>}
      />

      {canModerateContent && groupId != null && !permLoading ? (
        <Pressable accessibilityRole="button" style={styles.fab} onPress={openCreateModal}>
          <Text style={styles.fabText}>+</Text>
        </Pressable>
      ) : null}

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Новая новость</Text>
            <SecureText style={styles.modalGroupHint}>
              Группа: {selectedGroup.name} · id: {createGroupId ?? '—'}
            </SecureText>
            <TextInput
              placeholder="Заголовок"
              value={createTitle}
              onChangeText={setCreateTitle}
              style={styles.input}
            />
            <TextInput
              placeholder="Текст"
              value={createBody}
              onChangeText={setCreateBody}
              style={[styles.input, styles.inputMultiline]}
              multiline
            />
            {createImage?.uri ? (
              <Image source={{ uri: createImage.uri }} style={styles.pickedImage} resizeMode="cover" />
            ) : null}
            <Button title="Прикрепить фото" variant="secondary" onPress={pickNewsImage} disabled={createBusy} />
            {createImage ? (
              <Button title="Убрать фото" variant="secondary" onPress={() => setCreateImage(null)} disabled={createBusy} />
            ) : null}
            <View style={styles.modalRow}>
              <Button
                title="Отмена"
                variant="secondary"
                onPress={() => {
                  if (!createBusy) {
                    setCreateOpen(false);
                    setCreateImage(null);
                  }
                }}
                disabled={createBusy}
              />
              <Button title={createBusy ? '…' : 'Опубликовать'} onPress={submitCreate} disabled={createBusy} />
            </View>

            {createBusy ? (
              <View style={styles.modalBusy}>
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={styles.modalBusyText}>Отправка…</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  list: { padding: 16, paddingBottom: 100 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc', gap: 12 },
  pickerTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 16, textAlign: 'center' },
  groupRow: { marginBottom: 12 },
  newsRow: { marginBottom: 12 },
  pressed: { opacity: 0.85 },
  groupName: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  groupDesc: { fontSize: 14, color: '#64748b', marginTop: 6, lineHeight: 20 },
  newsHeader: { marginBottom: 12, gap: 10 },
  newsHeaderTop: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  sectionTabsScroll: { marginBottom: 12 },
  sectionTabsRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  sectionTabPill: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minWidth: 100,
    maxWidth: 200,
  },
  sectionTabPressed: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  sectionTabLabel: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  sectionTabType: { fontSize: 11, color: '#64748b', marginTop: 2 },
  currentGroupLabel: { fontSize: 16, fontWeight: '600', color: '#334155' },
  itemTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  meta: { fontSize: 13, color: '#64748b' },
  newsThumb: { width: '100%', height: 180, borderRadius: 10, marginTop: 10, backgroundColor: '#e2e8f0' },
  muted: { textAlign: 'center', color: '#94a3b8', marginTop: 24, padding: 16 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 28,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  fabText: { color: '#fff', fontSize: 28, fontWeight: '500', marginTop: -2 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  modalBox: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    maxHeight: '90%',
    position: 'relative',
    overflow: 'hidden',
  },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8, color: '#0f172a' },
  modalGroupHint: { fontSize: 13, color: '#64748b', marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  inputMultiline: { minHeight: 100, textAlignVertical: 'top' },
  pickedImage: { width: '100%', height: 140, borderRadius: 10, marginBottom: 12, backgroundColor: '#e2e8f0' },
  modalRow: { flexDirection: 'row', gap: 12, marginTop: 8, justifyContent: 'flex-end' },
  modalBusy: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  modalBusyText: { fontSize: 15, color: '#475569' },
});
