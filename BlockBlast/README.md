# Block Blast PWA

Автономная PWA-версия головоломки **Block Blast** (сетка `8×8`, drag-and-drop, комбо, частицы, Web Audio, офлайн-кэш).

## Состав архива
- `index.html` — игра, UI, логика, баннеры установки и обновления Service Worker.
- `manifest.webmanifest` — PWA-манифест с относительными путями.
- `sw.js` — Service Worker с кэшированием для офлайн-работы.
- `icon.svg` — иконка приложения.

## Публикация на GitHub Pages
1. Создайте репозиторий на GitHub и загрузите в корень ветки (`main`) все файлы из архива.
2. Откройте **Settings → Pages**.
3. В разделе **Build and deployment** выберите **Deploy from a branch**, укажите ветку `main` и папку `/ (root)`.
4. После публикации откройте `https://<username>.github.io/<repo>/`.

При следующих обновлениях увеличьте `CACHE_NAME` в `sw.js` (например, `block-blast-pwa-v2`).
