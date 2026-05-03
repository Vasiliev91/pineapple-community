/**
 * Комната приватного чата: сообщения, вложения (фото как base64 в JSON), ответ по свайпу,
 * индикатор набора через Socket.IO, галочки прочтения для своих исходящих.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { Swipeable } from 'react-native-gesture-handler';
import { useNavigation, useRoute } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { Button } from '../components/Button';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiDeletePrivateMessage,
  apiGetMyPrivateChats,
  apiGetPrivateMessages,
  apiLeavePrivateChat,
  apiRemovePrivateChatMember,
  apiSendPrivateMessage,
  apiUpdatePrivateMessage,
} from '../services/api';
import { getSocket } from '../services/socket';

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function renderMedia(media, compact) {
  if (media == null) return null;
  const images = Array.isArray(media.images) ? media.images : [];
  return images.map((img, idx) => {
    const uri =
      img.base64 && img.mimeType ? `data:${img.mimeType};base64,${img.base64}` : img.uri || img.url;
    if (!uri) return null;
    return (
      <Image
        key={idx}
        source={{ uri }}
        style={[styles.attachedImg, compact && styles.attachedImgSmall]}
        resizeMode="cover"
      />
    );
  });
}

export default function PrivateChatRoomScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const route = useRoute();
  const { token, user } = useAuth();
  const chatId = route.params?.chatId;
  const [chatMeta, setChatMeta] = useState(route.params?.chatSummary || null);

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const typingTimer = useRef(null);
  const [typingName, setTypingName] = useState(null);
  const listRef = useRef(null);

  const [infoOpen, setInfoOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [busyEdit, setBusyEdit] = useState(false);

  const mergeMessages = useCallback((incoming) => {
    setMessages((prev) => {
      const map = new Map();
      prev.forEach((m) => map.set(m.id, m));
      incoming.forEach((m) => map.set(m.id, m));
      return Array.from(map.values()).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    });
  }, []);

  const refreshMeta = useCallback(async () => {
    if (!token || !chatId) return;
    try {
      const list = await apiGetMyPrivateChats(token);
      const found = Array.isArray(list) ? list.find((c) => c.id === chatId) : null;
      if (found) setChatMeta(found);
    } catch {
      /* метаданные необязательны для отправки */
    }
  }, [token, chatId]);

  const loadHistory = useCallback(async () => {
    if (!token || !chatId) return;
    setLoading(true);
    try {
      const rows = await apiGetPrivateMessages(token, chatId, 80);
      setMessages(Array.isArray(rows) ? rows : []);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось загрузить сообщения');
    } finally {
      setLoading(false);
    }
  }, [token, chatId]);

  useEffect(() => {
    loadHistory();
    refreshMeta();
  }, [loadHistory, refreshMeta]);

  /** Резервное обновление, если сокет недоступен */
  useEffect(() => {
    if (!chatId || !token) return undefined;
    const id = setInterval(() => {
      apiGetPrivateMessages(token, chatId, 80)
        .then((rows) => {
          if (Array.isArray(rows)) mergeMessages(rows);
        })
        .catch(() => {});
    }, 6000);
    return () => clearInterval(id);
  }, [chatId, token, mergeMessages]);

  useEffect(() => {
    if (!chatId) return undefined;
    const sock = getSocket();
    if (!sock) return undefined;

    const join = () => sock.emit('join-private-chat', chatId);
    join();
    sock.on('connect', join);

    const onNew = (msg) => {
      if (msg.chatId !== chatId) return;
      mergeMessages([msg]);
    };
    const onEdited = (msg) => {
      if (msg.chatId !== chatId) return;
      mergeMessages([msg]);
    };
    const onDeleted = ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    };
    const onTyping = ({ name, isTyping }) => {
      if (!isTyping) {
        setTypingName(null);
        return;
      }
      setTypingName(name || 'Кто-то');
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTypingName(null), 2800);
    };

    sock.on('private-message', onNew);
    sock.on('private-message-edited', onEdited);
    sock.on('private-message-deleted', onDeleted);
    sock.on('private-user-typing', onTyping);

    return () => {
      sock.off('connect', join);
      sock.emit('leave-private-chat', chatId);
      sock.off('private-message', onNew);
      sock.off('private-message-edited', onEdited);
      sock.off('private-message-deleted', onDeleted);
      sock.off('private-user-typing', onTyping);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [chatId, mergeMessages]);

  const title =
    chatMeta?.type === 'GROUP'
      ? chatMeta?.name || 'Группа'
      : (chatMeta?.members || []).find((m) => m.userId !== user?.id)?.user?.name || 'Диалог';

  useLayoutEffect(() => {
    navigation.setOptions({
      title,
      headerRight: () => (
        <Pressable onPress={() => setInfoOpen(true)} style={styles.headerBtn} hitSlop={12}>
          <MaterialCommunityIcons name="information-outline" size={26} color="#2563eb" />
        </Pressable>
      ),
    });
  }, [navigation, title]);

  const isMember = Boolean((chatMeta?.members || []).some((m) => m.userId === user?.id));
  const myMembership = (chatMeta?.members || []).find((m) => m.userId === user?.id);
  const canManageGroup =
    user?.role === 'GOD' || (chatMeta?.type === 'GROUP' && myMembership?.role === 'OWNER');

  const send = async () => {
    const trimmed = text.trim();
    if (!trimmed && !replyTo) return;
    if (!token || !chatId) return;
    const payload = {
      text: trimmed || null,
      replyToId: replyTo?.id ?? undefined,
    };
    setText('');
    setReplyTo(null);
    try {
      const sock = getSocket();
      if (sock?.connected) sock.emit('private-typing', { privateChatId: chatId, isTyping: false });
      const msg = await apiSendPrivateMessage(token, chatId, payload);
      mergeMessages([msg]);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не отправлено');
    }
  };

  const onChangeTyping = (v) => {
    setText(v);
    const sock = getSocket();
    if (!sock?.connected || !chatId) return;
    sock.emit('private-typing', { privateChatId: chatId, isTyping: v.length > 0 });
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Доступ', 'Разрешите доступ к медиатеке');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.65,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    try {
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const mimeType = asset.mimeType || 'image/jpeg';
      const msg = await apiSendPrivateMessage(token, chatId, {
        text: null,
        media: { images: [{ base64, mimeType }] },
        replyToId: replyTo?.id ?? undefined,
      });
      setReplyTo(null);
      mergeMessages([msg]);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось отправить фото');
    }
  };

  const confirmDelete = (item) => {
    Alert.alert('Удалить сообщение?', undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiDeletePrivateMessage(token, chatId, item.id);
            setMessages((prev) => prev.filter((m) => m.id !== item.id));
          } catch (e) {
            Alert.alert('Ошибка', e.message);
          }
        },
      },
    ]);
  };

  const openEdit = (item) => {
    setEditId(item.id);
    setEditDraft(item.text || '');
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!editId) return;
    setBusyEdit(true);
    try {
      const updated = await apiUpdatePrivateMessage(token, chatId, editId, { text: editDraft });
      mergeMessages([updated]);
      setEditOpen(false);
      setEditId(null);
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    } finally {
      setBusyEdit(false);
    }
  };

  const longPressMessage = (item) => {
    const isMine = item.authorId === user?.id;
    const godMay = user?.role === 'GOD';
    const opts = [{ text: 'Отмена', style: 'cancel' }];
    if (isMine || godMay) opts.push({ text: 'Изменить', onPress: () => openEdit(item) });
    opts.push({
      text: 'Удалить',
      style: 'destructive',
      onPress: () => {
        if (!isMine && !godMay) {
          Alert.alert('Нельзя', 'Удалять можно только свои сообщения');
          return;
        }
        confirmDelete(item);
      },
    });
    Alert.alert('Сообщение', undefined, opts);
  };

  const swipeReply = (item) => (
    <View style={styles.swipeReply}>
      <Text style={styles.swipeReplyText}>Ответ</Text>
    </View>
  );

  const renderMessage = ({ item }) => {
    const mine = item.authorId === user?.id;
    const readOk = mine && item.isRead;
    return (
      <Swipeable renderLeftActions={() => swipeReply(item)} onSwipeableOpen={() => setReplyTo(item)}>
        <Pressable onLongPress={() => longPressMessage(item)} style={styles.msgOuter}>
          <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
            {!mine ? <Text style={styles.author}>{item.author?.name || 'Участник'}</Text> : null}
            {item.replyTo ? (
              <Text style={styles.replyHint}>
                ↪ {item.replyTo.author?.name}: {item.replyTo.text?.slice(0, 80) || '…'}
              </Text>
            ) : null}
            {renderMedia(item.media, false)}
            {item.text ? <Text style={styles.msgText}>{item.text}</Text> : null}
            <View style={styles.metaRow}>
              <Text style={styles.time}>
                {formatTime(item.createdAt)}
                {item.isEdited ? ' · изм.' : ''}
              </Text>
              {mine ? (
                <Text style={styles.readMark}>{readOk ? '✓✓' : '✓'}</Text>
              ) : null}
            </View>
          </View>
        </Pressable>
      </Swipeable>
    );
  };

  async function leaveChat() {
    try {
      await apiLeavePrivateChat(token, chatId);
      setInfoOpen(false);
      navigation.goBack();
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось выйти');
    }
  }

  async function removeMember(uid) {
    Alert.alert('Удалить участника?', '', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRemovePrivateChatMember(token, chatId, uid);
            await refreshMeta();
          } catch (e) {
            Alert.alert('Ошибка', e.message);
          }
        },
      },
    ]);
  }

  if (!chatId) {
    return (
      <View style={styles.center}>
        <Text>Некорректный чат</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      {replyTo ? (
        <View style={styles.replyBar}>
          <Text style={styles.replyBarText} numberOfLines={2}>
            Ответ на: {replyTo.author?.name}: {replyTo.text?.slice(0, 120) || '…'}
          </Text>
          <Pressable onPress={() => setReplyTo(null)} hitSlop={12}>
            <Text style={styles.replyBarClose}>✕</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563eb" />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          renderItem={renderMessage}
          contentContainerStyle={styles.listPad}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        />
      )}

      {typingName ? (
        <Text style={styles.typing}>
          {typingName} набирает сообщение…
        </Text>
      ) : null}

      <View style={styles.inputRow}>
        <Pressable onPress={pickPhoto} style={styles.iconAttach} hitSlop={10}>
          <MaterialCommunityIcons name="image-outline" size={26} color="#2563eb" />
        </Pressable>
        <TextInput
          style={styles.input}
          placeholder="Сообщение…"
          value={text}
          onChangeText={onChangeTyping}
          multiline
        />
        <Button title="Отпр." onPress={send} style={styles.sendBtn} />
      </View>

      <Modal visible={editOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Редактировать</Text>
            <TextInput
              style={styles.modalInput}
              value={editDraft}
              onChangeText={setEditDraft}
              multiline
            />
            <View style={styles.modalActions}>
              <Button title="Отмена" variant="secondary" onPress={() => setEditOpen(false)} />
              <Button title="Сохранить" onPress={saveEdit} disabled={busyEdit} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={infoOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.infoCard}>
            <Text style={styles.modalTitle}>Информация о чате</Text>
            <Text style={styles.metaLine}>Тип: {chatMeta?.type === 'GROUP' ? 'Группа' : 'Личный'}</Text>
            {chatMeta?.type === 'GROUP' ? (
              <>
                <Button
                  title="Добавить участника"
                  variant="secondary"
                  onPress={() => {
                    setInfoOpen(false);
                    navigation.navigate('NewPrivateChat', {
                      purpose: 'addMember',
                      chatId,
                      chatType: 'GROUP',
                    });
                  }}
                  style={styles.mb}
                />
                {(chatMeta.members || []).map((m) => (
                  <View key={m.userId} style={styles.memberRow}>
                    <Text style={styles.memberName}>{m.user?.name || `id ${m.userId}`}</Text>
                    {canManage && m.userId !== user?.id ? (
                      <Pressable onPress={() => removeMember(m.userId)}>
                        <Text style={styles.removeLink}>Удалить</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </>
            ) : (
              <Text style={styles.metaLine}>Участники видны в заголовке диалога.</Text>
            )}
            {isMember ? (
              <Button title="Покинуть чат" variant="secondary" onPress={leaveChat} style={styles.mb} />
            ) : (
              <Text style={styles.hintMuted}>Вы не состоите в этом чате (наблюдение).</Text>
            )}
            <Button title="Закрыть" onPress={() => setInfoOpen(false)} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f1f5f9' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerBtn: { paddingHorizontal: 8, marginRight: 4 },
  listPad: { padding: 12, paddingBottom: 8 },
  msgOuter: { marginBottom: 10 },
  bubble: {
    maxWidth: '92%',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: '#dbeafe',
    borderColor: '#bfdbfe',
  },
  author: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 4 },
  replyHint: { fontSize: 12, color: '#64748b', marginBottom: 6 },
  msgText: { fontSize: 16, color: '#0f172a' },
  attachedImg: { width: 220, height: 160, borderRadius: 10, marginBottom: 8 },
  attachedImgSmall: { width: 160, height: 120 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  time: { fontSize: 11, color: '#94a3b8' },
  readMark: { fontSize: 12, color: '#2563eb', fontWeight: '700' },
  typing: { paddingHorizontal: 16, fontSize: 13, color: '#64748b', fontStyle: 'italic' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  iconAttach: { paddingBottom: 10 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  sendBtn: { paddingHorizontal: 12 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#e0f2fe',
    borderBottomWidth: 1,
    borderBottomColor: '#bae6fd',
  },
  replyBarText: { flex: 1, fontSize: 13, color: '#0c4a6e', paddingRight: 8 },
  replyBarClose: { fontSize: 18, color: '#0369a1', fontWeight: '700' },
  swipeReply: {
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    backgroundColor: '#ecfdf5',
    marginBottom: 10,
    borderRadius: 12,
  },
  swipeReplyText: { color: '#047857', fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
    gap: 12,
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
    maxHeight: '85%',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 16,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  metaLine: { fontSize: 14, color: '#475569', marginBottom: 8 },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  memberName: { fontSize: 16, color: '#0f172a', fontWeight: '600' },
  removeLink: { color: '#dc2626', fontWeight: '600' },
  mb: { marginVertical: 8 },
  hintMuted: { fontSize: 13, color: '#94a3b8', marginVertical: 8 },
});
