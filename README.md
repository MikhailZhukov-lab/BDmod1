# Система Підтримки Прийняття Рішень

Вебзастосунок для вибору оптимального транспортного підрядника за набором критеріїв. Система дозволяє створювати альтернативи, задавати критерії з вагами `0..1`, заповнювати матрицю оцінювання, запускати аналітичний розрахунок і зберігати весь стан у `SQLite`.

Репозиторій: `https://github.com/MikhailZhukov-lab/BDmod1`

## Можливості

- додавання, редагування і видалення альтернатив;
- додавання критеріїв із типом `maximize` або `minimize`;
- задання ваг критеріїв у межах `0..1`;
- введення оцінок для кожної альтернативи;
- побудова матриці оцінювання;
- підтримка трьох стратегій аналізу;
- ранжування альтернатив;
- bar diagram для порівняння оцінок;
- збереження даних у локальній базі `SQLite`.

## Технології

- `HTML5`
- `CSS3`
- `JavaScript`
- `Node.js`
- `better-sqlite3`
- `SQLite`

## Структура проєкту

- [index.html](d:\BD Mod Project\index.html) — розмітка інтерфейсу.
- [styles.css](d:\BD Mod Project\styles.css) — стилі застосунку.
- [app.js](d:\BD Mod Project\app.js) — bootstrap фронтенду.
- [server.js](d:\BD Mod Project\server.js) — локальний HTTP сервер і робота з `SQLite`.
- [src/controllers/appController.js](d:\BD Mod Project\src\controllers\appController.js) — контролер подій і координація роботи застосунку.
- [src/services/analyticsService.js](d:\BD Mod Project\src\services\analyticsService.js) — аналітичний блок і реалізація `Strategy`.
- [src/data/store.js](d:\BD Mod Project\src\data\store.js) — клієнтське сховище стану.
- [src/data/stateRepository.js](d:\BD Mod Project\src\data\stateRepository.js) — обмін даними з API `/api/state`.
- [src/ui/renderer.js](d:\BD Mod Project\src\ui\renderer.js) — відмальовування інтерфейсу.
- [src/shared/utils.js](d:\BD Mod Project\src\shared\utils.js) — спільні утиліти.
- `data/logistics-state.sqlite` — файл бази даних, створюється автоматично.

## Запуск

### Варіант 1

```powershell
.\start.bat
```

або

```powershell
.\start.ps1
```

### Варіант 2

```powershell
npm install
npm start
```

Після запуску відкрий:

```text
http://127.0.0.1:8000/
```

## API

- `GET /api/state` — отримання поточного стану застосунку з `SQLite`.
- `PUT /api/state` — повне збереження поточного стану в `SQLite`.

## База даних

Сервер працює з файлом:

```text
data/logistics-state.sqlite
```

Використовуються таблиці:

- `alternatives`
- `criteria`
- `evaluations`
- `app_meta`

## Алгоритми оцінювання

### Адитивна згортка

`Q(Ai) = Σ Wj * Xij`

### Мультиплікативна згортка

`Q(Ai) = Π Xij ^ Wj`

### Обережна стратегія

`Q(Ai) = min(Wj * Xij)`

Перед оцінюванням виконується нормалізація значень методом `min-max` з урахуванням типу критерію.

## Примітка

Не відкривай `index.html` через `Live Server` на `127.0.0.1:5500`, якщо хочеш працювати зі `SQLite`. Для коректної роботи застосунок потрібно запускати саме через [server.js](d:\BD Mod Project\server.js), тобто на `http://127.0.0.1:8000/`.
