import { NativeModules, Platform } from 'react-native';

const { SecureScreenModule } = NativeModules;

/**
 * Защита экрана от скриншотов и записи.
 * Android: FLAG_SECURE через нативный модуль.
 * iOS: при отсутствии нативной реализации — no-op; можно расширить Swift-модулем.
 */
export function enableSecureScreen() {
  if (Platform.OS === 'android' && SecureScreenModule) {
    SecureScreenModule.enableSecureScreen();
  } else if (Platform.OS === 'ios' && SecureScreenModule) {
    SecureScreenModule.enableSecureScreen();
  }
}

export function disableSecureScreen() {
  if (Platform.OS === 'android' && SecureScreenModule) {
    SecureScreenModule.disableSecureScreen();
  } else if (Platform.OS === 'ios' && SecureScreenModule) {
    SecureScreenModule.disableSecureScreen?.();
  }
}

/**
 * iOS: подписка на скриншот (если реализовано в нативном модуле).
 * Возвращает объект с remove() или null.
 */
export function addScreenshotListener(callback) {
  if (Platform.OS === 'ios' && SecureScreenModule?.addScreenshotListener) {
    return SecureScreenModule.addScreenshotListener(callback);
  }
  return null;
}
