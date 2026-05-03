/**
 * Выбор города для фильтра контента (preferredCityId на сервере).
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '../context/AuthContext';
import { apiGetAllCities, apiSwitchCity } from '../services/api';

export default function CitySelector({ compact }) {
  const { token, currentCity, setCurrentCity, refreshMe } = useAuth();
  const [modalVisible, setModalVisible] = useState(false);
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadCities = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiGetAllCities(token);
      setCities(Array.isArray(data) ? data : []);
    } catch {
      setCities([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (modalVisible) loadCities();
  }, [modalVisible, loadCities]);

  const handleSelectCity = async (city) => {
    if (!token || !city?.id) return;
    try {
      const res = await apiSwitchCity(token, city.id);
      await refreshMe();
      setCurrentCity(res.city || city);
      setModalVisible(false);
    } catch {
      /* Alert можно добавить при необходимости */
    }
  };

  const label = currentCity?.name || 'Город не выбран';

  return (
    <>
      <Pressable
        style={[styles.selector, compact && styles.selectorCompact]}
        onPress={() => setModalVisible(true)}
        hitSlop={8}
      >
        <Text style={styles.cityName} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.arrow}>▼</Text>
      </Pressable>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Выберите город</Text>
            <FlatList
              data={cities}
              keyExtractor={(item) => String(item.id)}
              refreshing={loading}
              onRefresh={loadCities}
              ListEmptyComponent={
                <Text style={styles.empty}>{loading ? 'Загрузка…' : 'Нет городов'}</Text>
              }
              renderItem={({ item }) => (
                <Pressable style={styles.cityItem} onPress={() => handleSelectCity(item)}>
                  <Text style={styles.cityItemName}>{item.name}</Text>
                  {item.region ? <Text style={styles.cityItemRegion}>{item.region}</Text> : null}
                </Pressable>
              )}
            />
            <Pressable style={styles.closeButton} onPress={() => setModalVisible(false)}>
              <Text style={styles.closeButtonText}>Закрыть</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, maxWidth: 200 },
  selectorCompact: { maxWidth: 160 },
  cityName: { fontSize: 14, fontWeight: '700', color: '#0f172a', flexShrink: 1 },
  arrow: { fontSize: 10, marginLeft: 4, color: '#64748b' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    maxHeight: '75%',
    padding: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, textAlign: 'center', color: '#0f172a' },
  cityItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  cityItemName: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  cityItemRegion: { fontSize: 13, color: '#64748b', marginTop: 4 },
  closeButton: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#526b57',
    borderRadius: 10,
    alignItems: 'center',
  },
  closeButtonText: { color: '#fff', fontWeight: '700' },
  empty: { textAlign: 'center', color: '#94a3b8', padding: 16 },
});
