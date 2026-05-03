/**
 * Комментарии под анкетой: автор всегда виден. 👍/👎 анонимны для других пользователей.
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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
import { useFocusEffect } from '@react-navigation/native';

import SecureImage from './SecureImage';
import { Button } from './Button';
import { useAuth } from '../context/AuthContext';
import {
  apiAddCommentReply,
  apiAddProfileComment,
  apiDeleteProfileComment,
  apiGetProfileComments,
  apiRateComment,
  apiRemoveCommentRating,
  apiUpdateProfileComment,
} from '../services/api';

export default function ProfileComments({ profileId }) {
  const { token, user } = useAuth();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editDraft, setEditDraft] = useState('');

  const loadComments = useCallback(async () => {
    if (!token || profileId == null) return;
    setLoading(true);
    try {
      const data = await apiGetProfileComments(token, profileId, 30);
      setComments(Array.isArray(data) ? data : []);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [token, profileId]);

  useFocusEffect(
    useCallback(() => {
      loadComments();
    }, [loadComments]),
  );

  async function handleAddComment() {
    const t = newComment.trim();
    if (!t || !token) return;
    try {
      await apiAddProfileComment(token, profileId, t);
      setNewComment('');
      await loadComments();
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось добавить комментарий');
    }
  }

  /** Повторное нажатие на тот же тип — снимаем голос (оставаясь анонимным для остальных). */
  async function handleVote(commentId, type, currentUserVote) {
    try {
      if (currentUserVote === type) {
        await apiRemoveCommentRating(token, commentId);
      } else {
        await apiRateComment(token, commentId, type);
      }
      await loadComments();
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось изменить оценку');
    }
  }

  function openEdit(item) {
    setEditId(item.id);
    setEditDraft(item.content || '');
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!editId) return;
    try {
      await apiUpdateProfileComment(token, editId, editDraft.trim());
      setEditOpen(false);
      setEditId(null);
      await loadComments();
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не сохранено');
    }
  }

  function confirmDelete(commentId) {
    Alert.alert('Удалить комментарий?', '', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiDeleteProfileComment(token, commentId);
            await loadComments();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          }
        },
      },
    ]);
  }

  async function handleAddReply() {
    const t = replyText.trim();
    if (!t || !replyingTo) return;
    try {
      await apiAddCommentReply(token, replyingTo.id, t);
      setReplyingTo(null);
      setReplyText('');
      await loadComments();
    } catch (e) {
      Alert.alert('Ошибка', e.message || 'Не удалось отправить ответ');
    }
  }

  if (loading && comments.length === 0) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator color="#2563eb" />
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Комментарии</Text>

      <ScrollView style={styles.scroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {comments.length === 0 ? (
          <Text style={styles.empty}>Пока нет комментариев</Text>
        ) : (
          comments.map((item) => (
            <View key={item.id} style={styles.commentCard}>
              <View style={styles.commentHeader}>
                {item.author?.avatarMediaId != null ? (
                  <SecureImage mediaId={item.author.avatarMediaId} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.avatarPh]}>
                    <Text style={styles.avatarLetter}>{item.author?.name?.[0]?.toUpperCase() || '?'}</Text>
                  </View>
                )}
                <View style={styles.authorInfo}>
                  <Text style={styles.authorName}>{item.author?.name || 'Участник'}</Text>
                  <Text style={styles.date}>
                    {item.createdAt ? new Date(item.createdAt).toLocaleString('ru-RU') : ''}
                  </Text>
                </View>
        <TouchableOpacity
                  onPress={() => {
                    const opts = [{ text: 'Отмена', style: 'cancel' }];
                    if (
                      item.authorId === user?.id ||
                      user?.role === 'SUPER_ADMIN' ||
                      user?.role === 'GOD'
                    ) {
                      opts.push({ text: 'Изменить', onPress: () => openEdit(item) });
                      opts.push({
                        text: 'Удалить',
                        style: 'destructive',
                        onPress: () => confirmDelete(item.id),
                      });
                    }
                    opts.push({ text: 'Ответить', onPress: () => setReplyingTo(item) });
                    Alert.alert('Комментарий', undefined, opts);
                  }}
                >
                  <Text style={styles.more}>⋯</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.commentText}>{item.content}</Text>
              {item.isEdited ? <Text style={styles.edited}>изменено</Text> : null}

              <View style={styles.ratingRow}>
                <TouchableOpacity
                  style={styles.rateBtn}
                  onPress={() => handleVote(item.id, 'HELPFUL', item.userRating)}
                >
                  <Text style={[styles.rateTxt, item.userRating === 'HELPFUL' && styles.rateActive]}>
                    👍 {item.likesCount ?? item.helpfulCount ?? 0}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.rateBtn}
                  onPress={() => handleVote(item.id, 'UNHELPFUL', item.userRating)}
                >
                  <Text style={[styles.rateTxt, item.userRating === 'UNHELPFUL' && styles.rateActive]}>
                    👎 {item.dislikesCount ?? item.unhelpfulCount ?? 0}
                  </Text>
                </TouchableOpacity>
                {item._count?.replies > (item.replies?.length || 0) ? (
                  <Text style={styles.moreReplies}>+ ещё ответы</Text>
                ) : null}
              </View>

              {(item.replies || []).length ? (
                <View style={styles.repliesBox}>
                  {item.replies.map((r) => (
                    <View key={r.id} style={styles.replyRow}>
                      <Text style={styles.replyAuthor}>{r.author?.name}:</Text>
                      <Text style={styles.replyText}>{r.content}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>

      {replyingTo ? (
        <View style={styles.replyBox}>
          <Text style={styles.replyHint}>Ответ для {replyingTo.author?.name}</Text>
          <TextInput
            style={styles.replyInput}
            value={replyText}
            onChangeText={setReplyText}
            placeholder="Текст ответа…"
            multiline
          />
          <View style={styles.replyActions}>
            <Button title="Отмена" variant="secondary" onPress={() => setReplyingTo(null)} />
            <Button title="Отправить" onPress={handleAddReply} />
          </View>
        </View>
      ) : null}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={newComment}
          onChangeText={setNewComment}
          placeholder="Написать комментарий…"
          multiline
        />
        <Button title="Отпр." onPress={handleAddComment} />
      </View>

      <Modal visible={editOpen} transparent animationType="fade">
        <Pressable style={styles.modalBg} onPress={() => setEditOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Редактирование</Text>
            <TextInput style={styles.modalInput} value={editDraft} onChangeText={setEditDraft} multiline />
            <View style={styles.modalActions}>
              <Button title="Отмена" variant="secondary" onPress={() => setEditOpen(false)} />
              <Button title="Сохранить" onPress={saveEdit} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8 },
  loader: { paddingVertical: 16 },
  title: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  scroll: { maxHeight: 420 },
  empty: { color: '#94a3b8', textAlign: 'center', paddingVertical: 16 },
  commentCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  commentHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  avatar: { width: 40, height: 40, borderRadius: 20, marginRight: 10 },
  avatarPh: {
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetter: { fontSize: 16, color: '#64748b', fontWeight: '700' },
  authorInfo: { flex: 1 },
  authorName: { fontWeight: '700', fontSize: 14, color: '#0f172a' },
  date: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  more: { fontSize: 22, color: '#64748b', paddingHorizontal: 8 },
  commentText: { fontSize: 14, color: '#334155', lineHeight: 20 },
  edited: { fontSize: 11, color: '#94a3b8', fontStyle: 'italic', marginTop: 4 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 12 },
  rateBtn: { paddingVertical: 4 },
  rateTxt: { fontSize: 13, color: '#64748b' },
  rateActive: { color: '#2563eb', fontWeight: '700' },
  moreReplies: { fontSize: 12, color: '#94a3b8' },
  repliesBox: {
    marginTop: 10,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: '#e2e8f0',
  },
  replyRow: { marginTop: 8 },
  replyAuthor: { fontWeight: '700', fontSize: 12, color: '#475569' },
  replyText: { fontSize: 13, color: '#334155', marginTop: 2 },
  replyBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  replyHint: { fontSize: 12, color: '#64748b', marginBottom: 8 },
  replyInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
    minHeight: 64,
    textAlignVertical: 'top',
    backgroundColor: '#fff',
  },
  replyActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 6 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxHeight: 120,
    backgroundColor: '#fff',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16 },
  modalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 12 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 14 },
});
