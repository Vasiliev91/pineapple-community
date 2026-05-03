/**
 * Экран чата: история сообщений, Socket.IO, опросы, реакции.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { Button } from '../components/Button';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  apiAddReaction,
  apiDeleteMessage,
  apiGetMessages,
  apiRemoveReaction,
  apiSendMessage,
  apiUpdateMessage,
} from '../services/api';
import { getSocket } from '../services/socket';

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function summarizeReactions(reactions) {
  if (!reactions?.length) return '';
  const counts = {};
  reactions.forEach((r) => {
    counts[r.reaction] = (counts[r.reaction] || 0) + 1;
  });
  return Object.entries(counts)
    .map(([k, v]) => `${k}×${v}`)
    .join('  ');
}

export default function ChatRoomScreen() {
  useSecureScreen({ disableOnUnmount: false });
  const navigation = useNavigation();
  const route = useRoute();
  const { token, user } = useAuth();
  const chatId = route.params?.chatId;
  const chatName = route.params?.chatName || 'Чат';

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [typingName, setTypingName] = useState(null);
  const typingTimer = useRef(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editMessageId, setEditMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: chatName,
      headerRight: () => (
        <View style={styles.headerRightWrap}>
          <Pressable
            onPress={() => navigation.navigate('PollCreate', { chatId, chatName })}
            style={styles.headerBtn}
            hitSlop={12}
          >
            <MaterialCommunityIcons name="poll" size={24} color="#2563eb" />
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('ChatMembers', { chatId, chatName })}
            style={styles.headerBtn}
            hitSlop={12}
          >
            <MaterialCommunityIcons name="account-group-outline" size={26} color="#2563eb" />
          </Pressable>
        </View>
      ),
    });
  }, [navigation, chatId, chatName]);

  const mergeMessages = useCallback((incoming) => {
    setMessages((prev) => {
      const map = new Map();
      prev.forEach((m) => map.set(m.id, m));
      incoming.forEach((m) => map.set(m.id, m));
      return Array.from(map.values()).sort(
        (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
      );
    });
  }, []);

  const loadHistory = useCallback(async () => {
    if (!token || !chatId) return;
    setLoading(true);
    try {
      const rows = await apiGetMessages(token, chatId, 80);
      setMessages(rows);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось загрузить сообщения');
    } finally {
      setLoading(false);
    }
  }, [token, chatId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!chatId) return undefined;
    const sock = getSocket();
    if (!sock) return undefined;

    const join = () => sock.emit('join-chat', chatId);
    join();
    sock.on('connect', join);

    const onNew = (msg) => {
      if (msg.chatRoomId !== chatId) return;
      mergeMessages([msg]);
    };
    const onEdited = (msg) => {
      if (msg.chatRoomId !== chatId) return;
      mergeMessages([msg]);
    };
    const onDeleted = (messageId) => {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    };
    const onReaction = ({ messageId, reactions }) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
      );
    };
    const onTyping = ({ name, isTyping }) => {
      if (!isTyping) {
        setTypingName(null);
        return;
      }
      setTypingName(name || 'Кто-то');
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTypingName(null), 2500);
    };
    const onPollUpdated = () => {
      loadHistory();
    };

    sock.on('new-message', onNew);
    sock.on('message-edited', onEdited);
    sock.on('message-deleted', onDeleted);
    sock.on('reaction-updated', onReaction);
    sock.on('user-typing', onTyping);
    sock.on('poll-updated', onPollUpdated);

    return () => {
      sock.off('connect', join);
      sock.emit('leave-chat', chatId);
      sock.off('new-message', onNew);
      sock.off('message-edited', onEdited);
      sock.off('message-deleted', onDeleted);
      sock.off('reaction-updated', onReaction);
      sock.off('user-typing', onTyping);
      sock.off('poll-updated', onPollUpdated);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [chatId, mergeMessages, loadHistory]);

  const send = async () => {
    const trimmed = text.trim();
    if (!trimmed || !token || !chatId) return;
    setText('');
    const sock = getSocket();
    if (sock?.connected) {
      sock.emit('send-message', {
        chatRoomId: chatId,
        text: trimmed,
        chatRoomName: chatName,
      });
      sock.emit('typing', { chatRoomId: chatId, isTyping: false });
      return;
    }
    try {
      const msg = await apiSendMessage(token, chatId, { text: trimmed });
      mergeMessages([msg]);
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не отправлено');
    }
  };

  const onChangeTyping = (v) => {
    setText(v);
    const sock = getSocket();
    if (!sock?.connected || !chatId) return;
    sock.emit('typing', { chatRoomId: chatId, isTyping: v.length > 0 });
  };

  const openEditModal = (item) => {
    setEditMessageId(item.id);
    setEditDraft(item.text || '');
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!editMessageId || !token) return;
    setEditBusy(true);
    try {
      const sock = getSocket();
      if (sock?.connected) {
        sock.emit('edit-message', { messageId: editMessageId, text: editDraft });
      } else {
        const updated = await apiUpdateMessage(token, editMessageId, { text: editDraft });
        mergeMessages([updated]);
      }
      setEditOpen(false);
      setEditMessageId(null);
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = (item) => {
    Alert.alert('Удалить сообщение?', undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          const sock = getSocket();
          if (sock?.connected) {
            sock.emit('delete-message', { messageId: item.id });
          } else {
            try {
              await apiDeleteMessage(token, item.id);
              setMessages((prev) => prev.filter((m) => m.id !== item.id));
            } catch (e) {
              Alert.alert('Ошибка', e.message);
            }
          }
        },
      },
    ]);
  };

  const longPressMessage = (item) => {
    const isMine = item.authorId === user?.id;
    const opts = [{ text: 'Отмена', style: 'cancel' }];
    if (isMine) {
      opts.push({ text: 'Изменить', onPress: () => openEditModal(item) });
    }
    opts.push({ text: 'Удалить', style: 'destructive', onPress: () => confirmDelete(item) });
    Alert.alert('Сообщение', undefined, opts);
  };

  const toggleReaction = async (messageId, emoji) => {
    const msg = messages.find((m) => m.id === messageId);
    if (!msg || !token) return;
    const had = (msg.reactions || []).some(
      (r) => r.reaction === emoji && r.userId === user?.id,
    );
    try {
      const reactions = had
        ? await apiRemoveReaction(token, messageId, emoji)
        : await apiAddReaction(token, messageId, emoji);
      mergeMessages([{ ...msg, reactions }]);
    } catch (e) {
      Alert.alert('Ошибка', e.message);
    }
  };

  const renderMessage = ({ item }) => {
    const mine = item.authorId === user?.id;
    const rx = summarizeReactions(item.reactions);
    return (
      <Pressable onLongPress={() => longPressMessage(item)} style={styles.msgOuter}>
        <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
          {!mine ? (
            <Text style={styles.author}>{item.author?.name || 'Участник'}</Text>
          ) : null}
          {item.replyTo ? (
            <Text style={styles.replyHint}>
              ↪ {item.replyTo.author?.name}: {item.replyTo.text?.slice(0, 60)}
            </Text>
          ) : null}
          <Text style={styles.msgText}>{item.text || ''}</Text>
          {item.poll ? (
            <Pressable
              style={styles.pollLink}
              onPress={() =>
                navigation.navigate('PollResults', {
                  pollId: item.poll.id,
                  chatId,
                })
              }
            >
              <Text style={styles.pollLinkText}>Открыть опрос →</Text>
            </Pressable>
          ) : null}
          <Text style={styles.time}>
            {formatTime(item.createdAt)}
            {item.isEdited ? ' · изм.' : ''}
          </Text>
          <View style={styles.reactionsRow}>
            {REACTIONS.map((emoji) => (
              <Pressable key={emoji} onPress={() => toggleReaction(item.id, emoji)} hitSlop={4}>
                <Text style={styles.reactionChip}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
          {rx ? <Text style={styles.reactionsSummary}>{rx}</Text> : null}
        </View>
      </Pressable>
    );
  };

  if (!chatId) {
    return (
      <View style={styles.centered}>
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
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#2563eb" />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          renderItem={renderMessage}
          contentContainerStyle={styles.listPad}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        />
      )}
      {typingName ? (
        <Text style={styles.typing}>{typingName} печатает…</Text>
      ) : null}
      <View style={styles.inputRow}>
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
              <Button
                title="Отмена"
                variant="secondary"
                onPress={() => {
                  setEditOpen(false);
                  setEditMessageId(null);
                }}
              />
              <Button title="Сохранить" onPress={saveEdit} disabled={editBusy} />
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f1f5f9' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerRightWrap: { flexDirection: 'row', alignItems: 'center', marginRight: 8, gap: 4 },
  headerBtn: { paddingHorizontal: 6, paddingVertical: 4 },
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
  bubbleOther: {},
  author: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 4 },
  replyHint: { fontSize: 12, color: '#64748b', marginBottom: 6 },
  msgText: { fontSize: 16, color: '#0f172a' },
  pollLink: { marginTop: 8 },
  pollLinkText: { color: '#2563eb', fontWeight: '600' },
  time: { fontSize: 11, color: '#94a3b8', marginTop: 6 },
  reactionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  reactionChip: { fontSize: 18 },
  reactionsSummary: { fontSize: 12, color: '#475569', marginTop: 6 },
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
  modalTitle: { fontSize: 18, fontWeight: '700' },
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
});
