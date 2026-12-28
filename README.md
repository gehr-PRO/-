# Menyoo

Строгий одностраничный навигационный хаб для быстрого перехода к веб-проектам на GitHub Pages.

**Адрес:** [https://gehr-pro.github.io/-/](https://gehr-pro.github.io/-/)

## Проекты

| Клавиша | Проект | Ссылка |
| :---: | :--- | :--- |
| `1` | **Calendar** | [gehr-pro.github.io/-/Calendar/](https://gehr-pro.github.io/-/Calendar/) |
| `2` | **Service** | [gehr-pro.github.io/-/service/](https://gehr-pro.github.io/-/service/) |
| `3` | **BlockBlast** | [gehr-pro.github.io/-/BlockBlast/](https://gehr-pro.github.io/-/BlockBlast/) |

## Особенности

- **Минималистичный дизайн:** тёмная тема без лишних элементов и зависимостей.
- **Один файл:** вся разметка, стили и логика находятся в `index.html`.
- **Горячие клавиши:** быстрый переход к проектам нажатием клавиш `1`, `2` и `3`.
- **Адаптивность:** корректно отображается на десктопе и мобильных устройствах.

## Как обновить или добавить проект

1. Откройте `index.html` в любом текстовом редакторе.
2. В блоке `<div class="grid">` скопируйте любую карточку `<a class="card" ...>` и укажите:
   - ссылку в `href`,
   - название в `<h2 class="card-title">`,
   - путь в `<span class="card-url">`,
   - номер клавиши в `data-shortcut` и `<span class="card-key">`.
3. Обновите подсказку в `<footer>` и сохраните файл.
