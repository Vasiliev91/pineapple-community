# Pineapple / Community — закрытое сообщество по интересам

Монорепозиторий: **backend** (REST API на Node.js, Express, Prisma, PostgreSQL) и **frontend** (мобильное приложение на Expo / React Native). Пользователи проходят модерацию, модераторы ведут группы и разделы, супер-администратор управляет ролями и банами.

## Требования

- Node.js 20+
- PostgreSQL 16+ (локально или через Docker)
- Для мобильной разработки: Expo CLI, при необходимости — Android Studio / Xcode

## Переменные окружения

### Backend

Скопируйте пример и отредактируйте значения:

```bash
cd backend
cp .env.example .env
```

- `DATABASE_URL` — строка подключения Prisma к PostgreSQL  
- `JWT_SECRET` — секрет подписи JWT (в продакшене используйте длинную случайную строку; значение `changeme` при `NODE_ENV=production` приведёт к остановке сервера)  
- `PORT` — порт HTTP (по умолчанию `3000`)  
- `NODE_ENV` — в продакшене задайте `production` (влияет на CORS, текст ошибок 500, **обязательная проверка `CLIENT_URL`** при старте)  
- `CLIENT_URL` — origin фронтенда для CORS **в production** (например `https://app.example.com`); в development CORS разрешает `*`

### Frontend

```bash
cd frontend
cp .env.example .env
```

- `API_URL` и `EXPO_PUBLIC_API_URL` — базовый URL API (удобно задать одинаковыми).  
  Для **Android-эмулятора** к хосту часто обращаются как `http://10.0.2.2:3000`, для **реального устройства** укажите IP вашего ПК в локальной сети.  
  Значение пробрасывается в приложение через `app.config.js` → `extra.apiUrl` и `EXPO_PUBLIC_API_URL`.
- **Сборка APK/IP:** если в `frontend/.env` указано `EXPO_PUBLIC_API_URL=http://localhost:3000`, на **реальном телефоне** API будет недоступен — замените `localhost` на **LAN-IP компьютера**, где запущен backend (например `http://192.168.0.42:3000`), убедитесь, что firewall пропускает порт и сервер слушает не только `127.0.0.1`.
- **`EXPO_PUBLIC_ENV`** — `development` или `production`. В **production** нативная сборка отключает cleartext HTTP (`usesCleartextTraffic: false`); для продакшена укажите **HTTPS** в `EXPO_PUBLIC_API_URL`.

### Продакшен: критичные переменные

| Где | Переменная | Комментарий |
|-----|------------|-------------|
| Backend | `NODE_ENV=production` | Включает строгие проверки при старте |
| Backend | `DATABASE_URL` | Строка подключения к боевой БД |
| Backend | `JWT_SECRET` | Уникальный длинный секрет (не коммитить) |
| Backend | `CLIENT_URL` | Ровно origin клиента для CORS |
| Frontend (EAS / `.env`) | `EXPO_PUBLIC_ENV=production` | Отключение HTTP cleartext в APK/AAB |
| Frontend | `EXPO_PUBLIC_API_URL` | URL API по **https://** |

При `npm start` на backend перед запуском выполняется `check-env` (`DATABASE_URL`, `JWT_SECRET`). Полная проверка с `CLIENT_URL` выполняется в `src/index.js` при `NODE_ENV=production`.

## Установка зависимостей

**Backend:**

```bash
cd backend
npm install
```

**Frontend:**

```bash
cd frontend
npm install
```

## База данных (Prisma)

Из каталога `backend` при настроенном `DATABASE_URL` в `.env`:

```bash
npx prisma migrate dev
```

Команда применит миграции и при необходимости сгенерирует клиент.

## Заполнение тестовыми данными (seed)

Из каталога `backend`:

```bash
npx prisma db seed
```

После seed доступны учётные записи (см. комментарии в `backend/prisma/seed.js`):

| Email               | Пароль        | Роль / статус        |
|---------------------|---------------|----------------------|
| `super@admin.com`   | `Super123!`   | SUPER_ADMIN, APPROVED |
| `moderator@community.com` | `Moderator123!` | MODERATOR, APPROVED |
| `pending@user.com`  | `Pending123!`   | MEMBER, PENDING      |

Суперпользователь **`super@admin.com` / `Super123!`** создаётся через `upsert` по email с ролью `SUPER_ADMIN` и статусом `APPROVED`.

## Запуск backend

```bash
cd backend
npm run dev
```

Скрипт `dev` запускает сервер через **nodemon** (`src/index.js`), перезапуск при изменении файлов. Продакшен-старт: `npm start` (перед стартом выполняется `npm run check-env`).

## Запуск frontend (Expo)

```bash
cd frontend
npx expo start
```

Отдельно на Android:

```bash
cd frontend
npm run android
```

(то же самое, что `expo start --android`).

## Сборка APK / AAB (EAS Build)

В репозитории есть `frontend/eas.json` с профилями `development`, `preview` (APK), `production` (Android App Bundle).

Нужен аккаунт [Expo](https://expo.dev), установленный EAS CLI и настройка проекта в Expo Dashboard.

```bash
cd frontend
npm install -g eas-cli
eas login
eas build:configure
```

Примеры:

```bash
# Внутренняя сборка APK (preview)
eas build -p android --profile preview

# Продакшен — AAB для Google Play
eas build -p android --profile production
```

В EAS задайте секреты/переменные (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_ENV=production` и т.д.) по [документации Expo](https://docs.expo.dev/build-reference/variables/).

### Сборка IPA для iOS

1. Установите **Xcode** (только на macOS).
2. Зарегистрируйтесь в **Apple Developer Program** (платная подписка Apple).
3. Убедитесь, что **Bundle ID** совпадает с аккаунтом разработчика (в проекте: `com.pineapple.community` в `app.config.js`).
4. В каталоге `frontend`:

```bash
cd frontend
npx expo prebuild -p ios
eas build -p ios --profile production
```

Для подписи и профилей следуйте мастеру EAS и [руководству Expo по iOS](https://docs.expo.dev/submit/ios/).

### Публикация в магазины

- **Google Play:** загрузите `.aab` из профиля `production` в [Google Play Console](https://play.google.com/console), заполните карточку приложения, политику конфиденциальности, пройдите проверки. Команда отправки (после настройки submit): `eas submit -p android`.
- **App Store:** после успешной сборки IPA через EAS используйте `eas submit -p ios` или загрузку через Transporter; в [App Store Connect](https://appstoreconnect.apple.com) настройте метаданные, возрастной рейтинг и проверку Apple.

Подробности — в официальной документации [Expo Submit](https://docs.expo.dev/submit/introduction/).

## Docker (backend + PostgreSQL)

Из **корня репозитория** (где лежит `docker-compose.yml`):

```bash
docker compose up --build
```

Поднимется PostgreSQL и backend; при старте контейнера backend выполняется `prisma migrate deploy`. Задайте в окружении или `.env` у корня **`JWT_SECRET`**, для продакшен-CORS — **`CLIENT_URL`** (в `docker-compose` пробрасывается в сервис `backend`).

Первичное заполнение БД (после успешного старта):

```bash
docker compose exec backend npx prisma db seed
```

Остановка:

```bash
docker compose down
```

## Структура репозитория

- `backend/` — API (`/api/...`), Prisma, загрузка файлов  
- `frontend/` — Expo-приложение, `eas.json`  
- `docker-compose.yml` — оркестрация БД и backend  
