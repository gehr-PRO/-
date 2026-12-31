# Menyoo

Строгий одностраничный навигационный хаб для быстрого перехода к веб-проектам на GitHub Pages.

**Адрес:** <https://gehr-pro.github.io/-/>

## Проекты

| Клавиша | Проект | Ссылка | 
| ----- | ----- | ----- | 
| `1` | **Calendar** | [gehr-pro.github.io/-/Calendar/](https://gehr-pro.github.io/-/Calendar/) | 
| `2` | **Service** | [gehr-pro.github.io/-/service/](https://gehr-pro.github.io/-/service/) | 
| `3` | **BlockBlast** | [gehr-pro.github.io/-/BlockBlast/](https://gehr-pro.github.io/-/BlockBlast/) | 
| `4` | **Otsechka** | [gehr-pro.github.io/-/Otsechka/](https://gehr-pro.github.io/-/Otsechka/) | 
| `5` | **Cardboard** | [gehr-pro.github.io/-/Cardboard/](https://gehr-pro.github.io/-/Cardboard/) | 
| `6` | **Notes** | [gehr-pro.github.io/-/notes/](https://gehr-pro.github.io/-/notes/) | 

## Особенности

* **Минималистичный интерфейс:** тёмная тема, тонкие границы и моноширинные пути без лишнего декора.

* **Один файл:** вся разметка, стили и логика находятся в `index.html`.

* **Горячие клавиши:** мгновенный переход по клавишам `1`–`6` (игнорируются при фокусе в полях ввода и при зажатых модификаторах).

* **Адаптивность:** сетка автоматически перестраивается под мобильные экраны.

## Структура репозитория

```
/
├── index.html   # Главная страница портала Menyoo
└── README.md    # Документация проекта
```

## Добавление нового проекта

1. Откройте `index.html`.
2. В блоке `.grid` добавьте новую карточку `<a class="card" ...>` с нужным `href`, заголовком, путём и `data-shortcut`.
3. Обновите подсказку горячих клавиш в `<footer>`.
4. Добавьте проект в таблицу выше в `README.md`.

## Публикация

1. Поместите `index.html` в корень репозитория.
2. Включите **GitHub Pages** в настройках репозитория (ветка `main`, корень `/`).
