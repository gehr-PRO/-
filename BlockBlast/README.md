# Block Blast PWA (v7)

Автономная PWA-версия головоломки **Block Blast** (сетка `8×8`, drag-and-drop, комбо, частицы, Web Audio, викторина 12–25 на 600 вопросов).

## Что нового в v7
- Автосохранение и восстановление текущего раунда (`board`, `dock`, `score`, `combo`, `rescueUsedThisRun`, `isGameOver`) в `localStorage`.
- Полноценные цветовые темы (**Неон / Минимум / Ретро**), которые меняют и фон, и палитру блоков `PALETTE`.
- Вибрация (`navigator.vibrate`) при очистке линий, спасении и Game Over.
- Сброс серии ответов (`quizStreak`) при ошибке, фильтр тем и кнопка сброса истории вопросов в модалке викторины.
- Экспорт и импорт JSON-бэкапа (рекорд, статистика, тема, вибрация) с валидацией.
- `ResizeObserver` на `boardWrap` и `.dock`, валидация `questions.json` при загрузке.
- Разделённые записи `any` и `maskable` иконок в `manifest.webmanifest`.
- Кэш Service Worker обновлён до `block-blast-pwa-v7`.
