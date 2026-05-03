import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';

import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../services/api';

/**
 * Приватные файлы с сервера: GET /api/media/:id с Bearer (без JWT в query).
 * Файл кэшируется через expo-file-system, затем показывается локальный URI.
 */
const SecureImage = ({
  mediaId,
  uri,
  style,
  resizeMode = 'cover',
  showLoading = true,
  onPress,
  onError,
  ...props
}) => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(Boolean(mediaId));
  const [localUri, setLocalUri] = useState(null);
  const [loadError, setLoadError] = useState(false);

  /* Сброс ошибки при смене внешнего URI (режим без mediaId). */
  useEffect(() => {
    if (mediaId == null || mediaId === '') {
      setLoadError(false);
    }
  }, [uri, mediaId]);

  useEffect(() => {
    let cancelled = false;

    async function loadProtected() {
      if (mediaId == null || mediaId === '') {
        setLocalUri(null);
        setLoading(false);
        setLoadError(false);
        return;
      }
      if (!token) {
        setLoading(false);
        setLoadError(true);
        return;
      }

      setLoading(true);
      setLoadError(false);
      setLocalUri(null);

      try {
        const idStr = String(mediaId).trim();
        const base = API_BASE_URL.replace(/\/$/, '');
        const url = `${base}/api/media/${encodeURIComponent(idStr)}`;
        const cachePath = `${FileSystem.cacheDirectory}pineapple-media-${idStr}`;

        const download = await FileSystem.downloadAsync(url, cachePath, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (cancelled) return;

        if (download.status !== 200) {
          setLoadError(true);
          onError?.(new Error(`HTTP ${download.status}`));
          return;
        }

        setLocalUri(download.uri);
      } catch (err) {
        if (!cancelled) {
          setLoadError(true);
          onError?.(err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProtected();
    return () => {
      cancelled = true;
    };
    /* onError намеренно не в зависимостях — иначе лишние перезагрузки при инлайн-колбэке */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaId, token]);

  const handleImageDecodeError = () => {
    setLoadError(true);
    onError?.(new Error('Image decode failed'));
  };

  const handleLongPress = () => {
    Alert.alert(
      'Сохранение запрещено',
      'Изображения защищены от копирования и сохранения.',
      [{ text: 'OK' }],
    );
  };

  const handlePress = () => {
    if (onPress) onPress();
  };

  /* Внешние URL без mediaId */
  if (mediaId == null || mediaId === '') {
    if (!uri) return null;

    const strUri = String(uri);
    const looksLikePrivateUpload =
      strUri.includes('/uploads/') && (strUri.startsWith(API_BASE_URL) || strUri.startsWith('/'));

    if (looksLikePrivateUpload && __DEV__) {
      // eslint-disable-next-line no-console
      console.warn(
        'SecureImage: для /uploads используйте mediaId — прямой URL без авторизации недоступен.',
      );
    }

    return (
      <TouchableWithoutFeedback onLongPress={handleLongPress} onPress={handlePress}>
        <View style={[styles.container, style]}>
          <Image
            source={{ uri: strUri }}
            style={[styles.image, style]}
            resizeMode={resizeMode}
            onError={handleImageDecodeError}
            {...props}
          />
          {loadError ? (
            <View style={[StyleSheet.absoluteFillObject, styles.errorOverlay]}>
              <Text style={styles.errorText}>⚠️ Не удалось загрузить изображение</Text>
            </View>
          ) : null}
        </View>
      </TouchableWithoutFeedback>
    );
  }

  /* Ошибка загрузки приватного файла или отсутствует превью */
  if (loadError || (!loading && !localUri && mediaId)) {
    return (
      <TouchableWithoutFeedback onLongPress={handleLongPress} onPress={handlePress}>
        <View style={[styles.container, style, styles.errorContainer]}>
          <Text style={styles.errorText}>⚠️ Не удалось загрузить изображение</Text>
        </View>
      </TouchableWithoutFeedback>
    );
  }

  return (
    <TouchableWithoutFeedback onLongPress={handleLongPress} onPress={handlePress}>
      <View style={[styles.container, style]}>
        {loading && showLoading ? (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color="#526b57" />
          </View>
        ) : null}
        {localUri ? (
          <Image
            source={{ uri: localUri }}
            style={[styles.image, style]}
            resizeMode={resizeMode}
            onError={handleImageDecodeError}
            {...props}
          />
        ) : null}
      </View>
    </TouchableWithoutFeedback>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
    backgroundColor: 'rgba(255,255,255,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 48,
    minWidth: 48,
    padding: 8,
  },
  errorOverlay: {
    backgroundColor: 'rgba(241,245,249,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
  },
  errorText: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
  },
});

export default SecureImage;
