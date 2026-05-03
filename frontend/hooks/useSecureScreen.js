import { useEffect } from 'react';
import { Platform, Alert } from 'react-native';
import { enableSecureScreen, disableSecureScreen, addScreenshotListener } from '../native/SecureScreenModule';

/**
 * Хук для защиты экрана от скриншотов и записи.
 * Использовать на каждом экране с приватным контентом.
 */
const useSecureScreen = (options = {}) => {
  const { showWarning = true, disableOnUnmount = true } = options;

  useEffect(() => {
    enableSecureScreen();

    let subscription = null;
    if (Platform.OS === 'ios' && showWarning) {
      subscription = addScreenshotListener(() => {
        Alert.alert(
          'Скриншот запрещён',
          'В целях безопасности контента сообщества скриншоты отключены.',
          [{ text: 'OK' }],
        );
      });
    }

    return () => {
      if (disableOnUnmount) {
        disableSecureScreen();
      }
      if (subscription && typeof subscription.remove === 'function') {
        subscription.remove();
      }
    };
  }, [disableOnUnmount, showWarning]);
};

export default useSecureScreen;
