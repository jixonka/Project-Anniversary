# Карта нашей жизни

Интерактивная карта событий с фотографиями. События и загруженные фото хранятся на сервере, чтобы их видели все гости по ссылке.

## Локальный запуск

Требуется [Node.js](https://nodejs.org/) 18+.

```bash
npm install
npm start
```

Откройте [http://localhost:3000](http://localhost:3000).

## Выгрузка на GitHub

1. Создайте новый репозиторий на GitHub (без README, если уже есть в папке).
2. В корне проекта:

```bash
git init
git add .
git commit -m "Initial commit: anniversary life map"
git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/ВАШ_РЕПО.git
git push -u origin main
```

Секреты в репозиторий не кладите: файл `.env` уже в `.gitignore`.

## Деплой на Render.com

### Вариант A: через Blueprint (`render.yaml`)

1. Залейте код в GitHub.
2. В [Render Dashboard](https://dashboard.render.com) выберите **New → Blueprint**.
3. Подключите репозиторий — Render подхватит `render.yaml`.
4. Подтвердите создание **Web Service**.

### Вариант B: вручную (Web Service)

1. **New → Web Service**, подключите репозиторий.
2. Настройки:
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
3. Render сам задаёт переменную **`PORT`** — сервер её уже использует.

После деплоя откройте выданный URL вида `https://anniversary-life-map.onrender.com`.

### Постоянные фото и события

У бесплатного инстанса файловая система **не сохраняется** между пересборками и простоями. Чтобы **загрузки и `events.json` не пропадали**:

1. В настройках сервиса добавьте **Disk** (Persistent Disk) и укажите точку монтирования, например `/var/data`.
2. В разделе **Environment** добавьте переменную:

   | Key            | Value        |
   | -------------- | ------------ |
   | `STORAGE_ROOT` | `/var/data`  |

3. При использовании Blueprint раскомментируйте блок `disk` и `STORAGE_ROOT` в `render.yaml`.

Статика (`index.html`, `app.js`, `styles.css`) по-прежнему отдаётся из образа; в каталог на диске попадают только `data/` и `uploads/`.

## Переменные окружения

| Переменная | Описание |
| --------------- | -------- |
| `PORT`          | Порт HTTP (на Render задаётся автоматически). |
| `STORAGE_ROOT`  | Каталог для `data/events.json` и папки `uploads/`. По умолчанию — корень проекта. |

## Структура проекта

- `server.js` — API и раздача статики
- `app.js`, `index.html`, `styles.css` — клиент
- `data/` — JSON с событиями (создаётся при первом сохранении)
- `uploads/` — загруженные изображения
