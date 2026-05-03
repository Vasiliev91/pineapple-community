import * as SecureStore from 'expo-secure-store';

// expo-secure-store работает на обеих платформах
const STORAGE_CONFIG = {
  keychainService: 'pineapple_community',
  /** Не запрашивать биометрию при каждом доступе (Android). */
  requireAuthentication: false,
};

export const secureStorage = {
  async setItem(key, value) {
    try {
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      await SecureStore.setItemAsync(key, stringValue, STORAGE_CONFIG);
      return true;
    } catch (error) {
      console.error('SecureStorage set error:', error);
      return false;
    }
  },

  async getItem(key) {
    try {
      const value = await SecureStore.getItemAsync(key, STORAGE_CONFIG);
      if (value && (value.startsWith('{') || value.startsWith('['))) {
        return JSON.parse(value);
      }
      return value;
    } catch (error) {
      console.error('SecureStorage get error:', error);
      return null;
    }
  },

  async removeItem(key) {
    try {
      await SecureStore.deleteItemAsync(key, STORAGE_CONFIG);
      return true;
    } catch (error) {
      console.error('SecureStorage remove error:', error);
      return false;
    }
  },

  async clear() {
    const keys = ['@community_jwt', '@community_user', '@community_selected_group'];
    for (const key of keys) {
      await this.removeItem(key);
    }
  },
};

export default secureStorage;
