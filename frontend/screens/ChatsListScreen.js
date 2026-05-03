/**
 * Список «мои чаты» и публичные комнаты для вступления.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiGetAllChats,
  apiJoinChat,
} from '../services/api';

function ChatPreviewRow({ item, subtitle }) {
  const last = item.messages?.[0];
  const preview = last?.text ? last.text.slice(0, 80) : subtitle || 'Нет сообщений';
  return (
    <View style={styles.previewRow}>
      <MaterialCommunityIcons name="forum-outline" size={22} color="#64748b" />
      <View style={styles.previewTextWrap}>
        <Text style={styles.chatTitle}>{item.name}</Text>
        <Text style={styles.previewSub} numberOfLines={1}>
          {preview}
        </Text>
      </View>
    </View>
  );
}

export default function ChatsListScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const route = useRoute();
  const { token, currentCity, user } = useAuth();

  /** Вкладка GOD: сервер отдаёт все комнаты в myChats (см. backend getAllChats). */
  const godAllRooms = route.params?.godModeAllRooms === true && user?.role === 'GOD';
  const [myChats, setMyChats] = useState([]);
  const [publicChats, setPublicChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [joinPwdChat, setJoinPwdChat] = useState(null);
  const [joinPwd, setJoinPwd] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const data = await apiGetAllChats(token, currentCity?.id);
    setMyChats(data.myChats || []);
    setPublicChats(data.publicChats || []);
  }, [token, currentCity?.id]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        if (!token) return;
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) Alert.alert('Ошибка', e.message || 'Не удалось загрузить чаты');
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [token, load]),
  );

  const onRefresh = useCallback(async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      await load();
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Обновление не удалось');
    } finally {
      setRefreshing(false);
    }
  }, [token, load]);

  const openChat = (chat) => {
    navigation.navigate('ChatRoom', {
      chatId: chat.id,
      chatName: chat.name,
      chatType: chat.type,
    });
  };

  const doJoin = async (chat, password) => {
    if (!token) return;
    setJoinBusy(true);
    try {
      await apiJoinChat(token, chat.id, password);
      setJoinPwdChat(null);
      setJoinPwd('');
      await load();
      openChat(chat);
    } catch (e) {
      Alert.alert('Не удалось вступить', e.message || 'Ошибка');
    } finally {
      setJoinBusy(false);
    }
  };

  const joinPressed = (chat) => {
    if (chat.type === 'PROTECTED') {
      setJoinPwd('');
      setJoinPwdChat(chat);
      return;
    }
    doJoin(chat, undefined);
  };

  const sections = useMemo(() => {
    if (godAllRooms) {
      return [
        {
          title: 'Все комнаты сообщества',
          data: myChats.length ? myChats : [{ __placeholder: true, id: 'god-empty' }],
          variant: 'mine',
          empty: myChats.length === 0,
        },
      ];
    }
    const rows = [];
    rows.push({
      title: 'Мои чаты',
      data: myChats.length ? myChats : [{ __placeholder: true, id: 'mine-empty' }],
      variant: 'mine',
      empty: myChats.length === 0,
    });
    rows.push({
      title: 'Открытые чаты',
      data: publicChats.length ? publicChats : [{ __placeholder: true, id: 'pub-empty' }],
      variant: 'public',
      empty: publicChats.length === 0,
    });
    return rows;
  }, [godAllRooms, myChats, publicChats]);

  const renderItem = ({ item, section }) => {
    if (item.__placeholder && section.empty) {
      return (
        <Text style={styles.sectionLabelMuted}>
          {godAllRooms
            ? 'Нет активных комнат в выбранном городе'
            : section.variant === 'mine'
              ? 'Вы пока ни в одном чате'
              : 'Нет доступных публичных чатов'}
        </Text>
      );
    }
    if (item.__placeholder) return null;
    if (section.variant === 'mine') {
      return (
        <Pressable onPress={() => openChat(item)}>
          <Card style={styles.card}>
            <ChatPreviewRow item={item} />
          </Card>
        </Pressable>
      );
    }
    return (
      <Card style={styles.card}>
        <ChatPreviewRow item={item} subtitle="Публичный чат" />
        <Button title="Вступить" onPress={() => joinPressed(item)} style={styles.joinBtn} />
      </Card>
    );
  };

  const keyExtractor = (item, index) =>
    item.__placeholder ? String(item.id) : `${item.id}-${index}`;

  if (!token) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>Нужна авторизация</Text>
      </View>
    );
  }

  if (loading && myChats.length === 0 && publicChats.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {!godAllRooms ? (
        <View style={styles.toolbar}>
          <Button
            title="Создать чат"
            onPress={() => navigation.navigate('CreateChat')}
            style={styles.toolbarBtn}
          />
        </View>
      ) : null}

      <SectionList
        sections={sections}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        renderSectionHeader={({ section: { title } }) => (
          <Text style={styles.sectionLabel}>{title}</Text>
        )}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContent}
      />

      <Modal visible={joinPwdChat != null} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Пароль чата</Text>
            <TextInput
              style={styles.input}
              placeholder="Пароль"
              secureTextEntry
              value={joinPwd}
              onChangeText={setJoinPwd}
            />
            <View style={styles.modalActions}>
              <Button
                title="Отмена"
                variant="secondary"
                onPress={() => {
                  setJoinPwdChat(null);
                  setJoinPwd('');
                }}
              />
              <Button
                title="Войти"
                disabled={joinBusy}
                onPress={() => joinPwdChat && doJoin(joinPwdChat, joinPwd)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  muted: { color: '#94a3b8' },
  toolbar: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  toolbarBtn: { alignSelf: 'flex-start' },
  listContent: { paddingBottom: 24 },
  sectionLabel: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginHorizontal: 16, marginTop: 16, marginBottom: 8 },
  sectionLabelMuted: { color: '#64748b', marginHorizontal: 16, marginVertical: 12 },
  card: { marginHorizontal: 16 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  previewTextWrap: { flex: 1 },
  chatTitle: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  previewSub: { fontSize: 13, color: '#64748b', marginTop: 4 },
  joinBtn: { marginTop: 12 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
});
