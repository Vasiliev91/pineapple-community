/**
 * Динамическая конфигурация Expo (`config` приходит из app.json).
 * API URL: EXPO_PUBLIC_API_URL, затем API_URL, затем static extra.apiUrl.
 *
 * EXPO_PUBLIC_ENV:
 * - development (или не задано) — разрешён cleartext HTTP для локальной отладки;
 * - production — только HTTPS (usesCleartextTraffic: false).
 */
export default ({ config }) => {
  const isProduction = process.env.EXPO_PUBLIC_ENV === 'production';
  /** Разрешить HTTP к API при production (только для тестов; с HTTPS отключите). */
  const allowCleartext =
    process.env.EXPO_PUBLIC_ALLOW_CLEARTEXT === 'true' ||
    process.env.EXPO_PUBLIC_ALLOW_CLEARTEXT === '1';

  return {
    ...config,
    name: 'Pineapple Community',
    slug: 'pineapple-community',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    splash: {
      image: './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: '#ffffff',
    },
    assetBundlePatterns: ['**/*'],
    ios: {
      ...config.ios,
      supportsTablet: false,
      bundleIdentifier: 'com.pineapple.community',
      infoPlist: {
        ...(config.ios?.infoPlist || {}),
        UIUserInterfaceStyle: 'Light',
        UIScreenCapturable: false,
        /** Пустой список: не объявляем типы документов для «Открыть в…» / расширений. */
        CFBundleDocumentTypes: [],
      },
    },
    android: {
      ...config.android,
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#ffffff',
      },
      package: 'com.pineapple.community',
      permissions: ['BLUETOOTH'],
      windowSoftInputMode: 'adjustResize',
    },
    web: {
      favicon: './assets/favicon.png',
    },
    scheme: config.scheme ?? 'pineapple-community',
    extra: {
      ...(config.extra || {}),
      apiUrl:
        process.env.EXPO_PUBLIC_API_URL ||
        process.env.API_URL ||
        config.extra?.apiUrl ||
        'http://localhost:3000',
      /** Пробрасываем в JS для логики окружения (дублирует EXPO_PUBLIC_ENV из env). */
      appEnv: process.env.EXPO_PUBLIC_ENV || 'development',
    },
    plugins: [
      [
        'expo-build-properties',
        {
          android: {
            /**
             * По умолчанию в production только HTTPS.
             * EXPO_PUBLIC_ALLOW_CLEARTEXT=true — для APK против HTTP (например IP Cloud.ru без TLS).
             */
            usesCleartextTraffic: !isProduction || allowCleartext,
          },
          ios: {
            // expo-build-properties для SDK 51 требует минимум 13.4
            deploymentTarget: '13.4',
          },
        },
      ],
    ],
  };
};
