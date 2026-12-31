# Menyoo-notes (v2.1)

SPA/PWA-приложение для заметок, карточек людей и обмена напоминаниями между пользователями в стиле **Liquid Glass** на бесплатном тарифе **Firebase Spark**.

## Состав проекта

- `index.html` — основная разметка SPA.
- `styles.css` — адаптивный дизайн в стиле Liquid Glass.
- `app.js` — вся логика (авторизация, профиль, код Menyoo, заметки, люди, напоминания, атомарная синхронизация через `writeBatch`, офлайн-режим, навигация и свайпы).
- `firebase-config.js` — модульная конфигурация Firebase Web App (`menyoo-notes`).
- `manifest.json` — манифест PWA.
- `service-worker.js` — кэширование ресурсов и обновление версии.
- `firestore.rules` — правила безопасности Cloud Firestore с `existsAfter()` и `getAfter()`.
- `icons/` — иконки 192×192 и 512×512.

## Развёртывание на GitHub Pages

1. Создайте репозиторий на GitHub и загрузите все файлы из этой папки в корень ветки `main`.
2. Перейдите в **Settings → Pages → Build and deployment** и выберите ветку `main` (`/root`).
3. В консоли Firebase (**Authentication → Settings → Authorized domains**) добавьте домен `<username>.github.io`.
4. В **Firestore Database → Rules** вставьте содержимое `firestore.rules` и нажмите **Publish**.
