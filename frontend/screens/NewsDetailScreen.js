/**
 * Детальная карточка новости: GET/PUT/DELETE /api/news/:id
 */
import React, { useCallback, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import SecureImage from '../components/SecureImage';
import SecureText from '../components/SecureText';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import {
  API_BASE_URL,
  apiDeleteNews,
  apiGetGroupPermissions,
  apiGetNewsById,
  apiUpdateNews,
} from '../services/api';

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

function resolveMediaUri(path) {
  if (!path) return null;
  return path.startsWith('/') ? `${API_BASE_URL}${path}` : path;
}

async function computeCanManageNews(token, user, newsItem) {
  if (!user || !newsItem) return false;
  if (newsItem.authorId === user.id) return true;
  if (user.role === 'SUPER_ADMIN') return true;
  if (newsItem.groupId != null) {
    try {
      const p = await apiGetGroupPermissions(token, newsItem.groupId);
      return p?.canModerateContent === true;
    } catch {
      return false;
    }
  }
  return false;
}

export default function NewsDetailScreen({ route, navigation }) {
  useSecureScreen({ disableOnUnmount: false });

  const { newsId } = route.params || {};
  const { token, user } = useAuth();
  const [news, setNews] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (newsId == null) return;
    setError(null);
    const item = await apiGetNewsById(token, newsId);
    setNews(item);
    const manage = await computeCanManageNews(token, user, item);
    setCanManage(manage);
    setEditTitle(item.title || '');
    setEditBody(item.content || '');
  }, [token, user, newsId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) {
            setError(e.message || String(e));
            setNews(null);
            setCanManage(false);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      title: news?.title || route.params?.title || 'Новость',
    });
  }, [navigation, news, route.params?.title]);

  async function onSaveEdit() {
    if (!news || !editTitle.trim()) {
      Alert.alert('Ошибка', 'Укажите заголовок');
      return;
    }
    setSaving(true);
    try {
      const updated = await apiUpdateNews(token, news.id, {
        title: editTitle.trim(),
        content: editBody,
      });
      setNews(updated);
      setEditing(false);
      setEditTitle(updated.title || '');
      setEditBody(updated.content || '');
    } catch (e) {
      Alert.alert('Ошибка', e.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!news) return;
    Alert.alert('Удалить новость?', news.title, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await apiDeleteNews(token, news.id);
            navigation.goBack();
          } catch (e) {
            Alert.alert('Ошибка', e.message || String(e));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  }

  if (loading && !news) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Загрузка…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
        <Button
          title="Повторить"
          onPress={async () => {
            setLoading(true);
            setError(null);
            try {
              await load();
            } catch (e) {
              setError(e.message || String(e));
              setNews(null);
              setCanManage(false);
            } finally {
              setLoading(false);
            }
          }}
        />
      </View>
    );
  }

  if (!news) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Новость не найдена</Text>
      </View>
    );
  }

  const imageMedia = (news.media || []).filter((m) => m.type === 'IMAGE');
  const videoMedia = (news.media || []).filter((m) => m.type === 'VIDEO');

  return (
    <ScrollView contentContainerStyle={styles.container} style={styles.flex}>
      {editing ? (
        <Card>
          <Text style={styles.label}>Заголовок</Text>
          <TextInput style={styles.input} value={editTitle} onChangeText={setEditTitle} />
          <Text style={styles.label}>Текст</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline]}
            value={editBody}
            onChangeText={setEditBody}
            multiline
            textAlignVertical="top"
          />
          <View style={styles.row}>
            <Button title="Отмена" variant="secondary" onPress={() => {
              setEditing(false);
              setEditTitle(news.title || '');
              setEditBody(news.content || '');
            }} disabled={saving} />
            <Button title={saving ? '…' : 'Сохранить'} onPress={onSaveEdit} disabled={saving} />
          </View>
        </Card>
      ) : (
        <Card>
          <SecureText style={styles.title}>{news.title}</SecureText>
          <SecureText style={styles.meta}>
            {formatDate(news.createdAt)} · {news.author?.name || '—'}
          </SecureText>
          <SecureText style={styles.body}>{news.content}</SecureText>
        </Card>
      )}

      {!editing && imageMedia.length > 0 ? (
        <View style={styles.mediaBlock}>
          {imageMedia.map((m) => (
            <SecureImage key={m.id} mediaId={m.id} style={styles.fullImage} resizeMode="contain" />
          ))}
        </View>
      ) : null}

      {!editing && videoMedia.length > 0 ? (
        <Card>
          <SecureText style={styles.videoHint}>
            Прикреплённые видео ({videoMedia.length}) — откройте в браузере по URL с сервера.
          </SecureText>
          {videoMedia.map((m) => (
            <SecureText key={m.id} style={styles.videoUrl}>
              {resolveMediaUri(m.url) || m.url}
            </SecureText>
          ))}
        </Card>
      ) : null}

      {canManage && !editing ? (
        <View style={styles.actions}>
          <Button
            title="Редактировать"
            variant="secondary"
            onPress={() => {
              setEditTitle(news.title || '');
              setEditBody(news.content || '');
              setEditing(true);
            }}
            disabled={deleting}
          />
          <Button title={deleting ? '…' : 'Удалить'} variant="secondary" onPress={confirmDelete} disabled={deleting} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  container: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f8fafc', gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  meta: { fontSize: 14, color: '#64748b', marginBottom: 16 },
  body: { fontSize: 16, color: '#334155', lineHeight: 24 },
  muted: { color: '#94a3b8', fontSize: 14 },
  error: { color: '#b91c1c', textAlign: 'center' },
  mediaBlock: { marginTop: 12, gap: 12 },
  fullImage: { width: '100%', height: 220, borderRadius: 10, backgroundColor: '#e2e8f0' },
  videoHint: { fontSize: 14, color: '#64748b', marginBottom: 8 },
  videoUrl: { fontSize: 12, color: '#2563eb', marginBottom: 6 },
  actions: { marginTop: 16, gap: 10 },
  row: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  label: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  inputMultiline: { minHeight: 160, textAlignVertical: 'top' },
});
