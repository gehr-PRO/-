# Технологические карты лент (v3 + Firebase Auth + Firestore + PWA)

Проект собран на базе исходного `карты лент_v3.html` с сохранением всех вкладок (состав нитей, схема картона, проборка галев), редактора, печати, экспорта/импорта JSON и `localStorage`.

## Что добавлено
- **Firebase Auth** (Email/пароль, регистрация, вход через Google) для проекта `cardboard-xbl`.
- **Cloud Firestore** (`users/{uid}/ribbons`) с синхронизацией в реальном времени и автоматическим фолбэком в `localStorage`.
- **PWA** (`manifest.webmanifest`, `sw.js`, `icon.svg`, `404.html`, кнопка установки).

## Деплой на GitHub Pages
1. Распакуйте архив и загрузите файлы в корень ветки `main`.
2. Включите **Settings → Pages → Deploy from a branch** (`main`, `/ (root)`).
3. В Firebase Console → **Authentication → Settings → Authorized domains** добавьте ваш домен `*.github.io`.
