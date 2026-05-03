/**
 * Просмотр раздела группы: TEXT, GALLERY, PROFILES, CUSTOM.
 */
import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Card } from '../components/Card';
import SecureImage from '../components/SecureImage';
import SecureText from '../components/SecureText';
import { useAuth } from '../context/AuthContext';
import useSecureScreen from '../hooks/useSecureScreen';
import { API_BASE_URL, apiGetProfilesByGroup, apiGetSection } from '../services/api';

function resolveMediaUri(path) {
  if (!path) return null;
  return path.startsWith('/') ? `${API_BASE_URL}${path}` : path;
}

function textFromContentJson(contentJson) {
  if (contentJson == null) return '';
  if (typeof contentJson === 'string') return contentJson;
  if (typeof contentJson === 'object' && typeof contentJson.text === 'string') return contentJson.text;
  return '';
}

function galleryUrls(contentJson) {
  if (!contentJson?.images || !Array.isArray(contentJson.images)) return [];
  return contentJson.images
    .map((item) => (typeof item === 'string' ? item : item?.url))
    .filter(Boolean);
}

/** Элементы галереи: server может добавить contentJson._hydratedImages с mediaId для /uploads */
function galleryDisplayItems(contentJson) {
  const hydrated = contentJson?._hydratedImages;
  if (Array.isArray(hydrated) && hydrated.length > 0) {
    return hydrated;
  }
  return galleryUrls(contentJson).map((u) => ({
    url: resolveMediaUri(u),
    mediaId: null,
  }));
}

function profileDisplaySettings(contentJson) {
  const st = contentJson?.settings && typeof contentJson.settings === 'object' ? contentJson.settings : {};
  return {
    showEmail: st.showEmail !== false,
    showBio: st.showBio !== false,
    showInterests: st.showInterests !== false,
  };
}

function renderCustomBlock(contentJson) {
  if (contentJson == null) {
    return <SecureText style={styles.muted}>Контент не задан</SecureText>;
  }
  if (typeof contentJson === 'string') {
    return <SecureText style={styles.body}>{contentJson}</SecureText>;
  }
  if (typeof contentJson.body === 'string') {
    return <SecureText style={styles.body}>{contentJson.body}</SecureText>;
  }
  if (typeof contentJson.markdown === 'string') {
    return <SecureText style={styles.body}>{contentJson.markdown}</SecureText>;
  }
  try {
    return <SecureText style={styles.mono}>{JSON.stringify(contentJson, null, 2)}</SecureText>;
  } catch {
    return <SecureText style={styles.muted}>Некорректные данные</SecureText>;
  }
}

const GAP = 8;
const COLS = 2;
const winWDimensions = Dimensions.get('window').width;

export default function SectionViewScreen({ route, navigation }) {
  useSecureScreen({ disableOnUnmount: false });

  const { sectionId, title: paramTitle } = route.params || {};
  const { token } = useAuth();
  const [section, setSection] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (sectionId == null) return;
    setError(null);
    const s = await apiGetSection(token, sectionId);
    setSection(s);
    if (s?.type === 'PROFILES' && s.groupId != null) {
      const list = await apiGetProfilesByGroup(token, s.groupId);
      setProfiles(Array.isArray(list) ? list : []);
    } else {
      setProfiles([]);
    }
  }, [token, sectionId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await load();
        } catch (e) {
          if (!cancelled) setError(e.message || String(e));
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
      title: section?.title || paramTitle || 'Раздел',
    });
  }, [navigation, section, paramTitle]);

  if (loading && !section) {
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
      </View>
    );
  }

  if (!section) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Раздел не найден</Text>
      </View>
    );
  }

  const contentJson = section.contentJson;

  if (section.type === 'TEXT') {
    const txt = textFromContentJson(contentJson);
    return (
      <ScrollView contentContainerStyle={styles.scrollPad} style={styles.flex}>
        <Card>
          <SecureText style={styles.body}>{txt || 'Текст не заполнен (contentJson.text)'}</SecureText>
        </Card>
      </ScrollView>
    );
  }

  if (section.type === 'GALLERY') {
    const items = galleryDisplayItems(contentJson);
    const pad = 16;
    const tileW = Math.floor((winWDimensions - pad * 2 - GAP) / COLS);
    return (
      <ScrollView contentContainerStyle={styles.scrollPad} style={styles.flex}>
        {items.length === 0 ? (
          <SecureText style={styles.muted}>Нет изображений (contentJson.images)</SecureText>
        ) : (
          <View style={[styles.galleryGrid, { paddingHorizontal: pad }]}>
            {items.map((item, i) => {
              const url = typeof item?.url === 'string' ? item.url : '';
              const mid = item?.mediaId != null ? Number(item.mediaId) : null;
              const externalOk =
                url &&
                !url.includes('/uploads/') &&
                (url.startsWith('http://') || url.startsWith('https://'));
              return (
                <View
                  key={`${mid ?? 'x'}-${i}`}
                  style={[
                    styles.galleryTile,
                    {
                      width: tileW,
                      height: tileW,
                      marginRight: i % COLS === COLS - 1 ? 0 : GAP,
                      marginBottom: GAP,
                    },
                  ]}
                >
                  {mid != null && Number.isFinite(mid) ? (
                    <SecureImage mediaId={mid} style={styles.galleryImageFill} resizeMode="cover" />
                  ) : externalOk ? (
                    <SecureImage uri={url} style={styles.galleryImageFill} resizeMode="cover" />
                  ) : (
                    <View style={styles.galleryPlaceholder} />
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    );
  }

  if (section.type === 'PROFILES') {
    const { showEmail, showBio, showInterests } = profileDisplaySettings(contentJson);
    return (
      <FlatList
        data={profiles}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listPad}
        style={styles.flex}
        ListEmptyComponent={<SecureText style={styles.muted}>Участников с анкетами пока нет</SecureText>}
        renderItem={({ item }) => (
          <Card>
            <SecureText style={styles.name}>{item.user?.name || 'Участник'}</SecureText>
            {showEmail ? <SecureText style={styles.meta}>{item.user?.email}</SecureText> : null}
            {showBio && item.bio ? <SecureText style={styles.body}>{item.bio}</SecureText> : null}
            {showInterests && item.interests?.length ? (
              <SecureText style={styles.tags}>Интересы: {item.interests.join(', ')}</SecureText>
            ) : null}
          </Card>
        )}
      />
    );
  }

  if (section.type === 'CUSTOM') {
    return (
      <ScrollView contentContainerStyle={styles.scrollPad} style={styles.flex}>
        <Card>{renderCustomBlock(contentJson)}</Card>
      </ScrollView>
    );
  }

  return (
    <View style={styles.center}>
      <Text style={styles.muted}>Неизвестный тип раздела</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f8fafc' },
  scrollPad: { padding: 16, paddingBottom: 32 },
  listPad: { padding: 16, paddingBottom: 32 },
  body: { fontSize: 16, color: '#334155', lineHeight: 24 },
  muted: { fontSize: 15, color: '#94a3b8', textAlign: 'center' },
  error: { color: '#b91c1c', fontSize: 15, textAlign: 'center' },
  mono: { fontSize: 12, color: '#0f172a' },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  galleryTile: { borderRadius: 10, overflow: 'hidden', backgroundColor: '#e2e8f0' },
  galleryImageFill: { width: '100%', height: '100%' },
  galleryPlaceholder: { flex: 1, backgroundColor: '#cbd5e1' },
  name: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginBottom: 8 },
  tags: { marginTop: 8, fontSize: 14, color: '#475569' },
});
