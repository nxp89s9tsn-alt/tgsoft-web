# GIFTUM — Telegram Gifts Platform (NFT Mini App)

Премиальная платформа коллекционных подарков Telegram: живой каталог NFT-коллекций
с данными маркетплейсов, демонстрационные кейсы и апгрейды с provably fair-механикой.

**v4.0** — полная продуктовая переработка: единый слой данных с адаптерами внешних
API, настоящие изображения и цены вместо эмодзи и снапшотов, архитектура
«фронтенд ↔ API ↔ маркетплейсы», Telegram-first UX.

---

## Что внутри

| Раздел | Статус | Данные |
| --- | --- | --- |
| **Каталог** | 125 коллекций, живые floor, фото, тиражи, 24ч-дельты | Portals API (+ TonAPI-фолбэк фото) |
| **Кейсы** | 6 кейсов, RTP 97%, provably fair (sha256) | состав — реальные коллекции, floor — живой |
| **Апгрейд** | демо-механика, прозрачная формула шанса | очковые стоимости + live floor цели |
| **Задания** | ежедневный бонус (серия), 3 задачи | серверные начисления в очках |
| **Профиль** | аватар Telegram, инвентарь с NFT-картинками, история `/api/history` | реальные метаданные коллекций |

Валюта приложения — **демо-очки без денежной стоимости** (1 очко ≈ 1 TON рыночного
floor для наглядности). Депозитов, выводов и ставок нет; цены в каталоге —
настоящие, в TON, с указанием источника и времени обновления.

---

## Архитектура

```
api/
  core.py                  # конфиг, логирование, HTTP-клиент с ретраями, rate limiter
  cache.py                 # TTL-кеш с single-flight + дисковый кеш изображений
  models.py                # единые DTO (Gift, GiftPage, SourceStatus)
  marketplaces/
    adapters.py            # PortalsAdapter (primary), TonApiAdapter (fallback), rate buckets
    registry.py            # слияние источников, stale-семантика, статусы, Getgems=disabled
  services/
    gifts.py               # каталог: пагинация/поиск/сортировка, маппинг экономики по slug
    images.py              # resolve slug -> реальный URL, загрузка, кеш, честный 404
    telegram.py            # серверная проверка initData (HMAC-SHA256, replay-защита)
  routers/
    gifts.py               # /api/gifts, /api/gifts/{slug}, /api/img/{slug}, /api/sources
    economy.py             # /api/state, /api/cases, /api/case/open, /api/upgrade,
                           # /api/contract, /api/sell, /api/bonus, /api/history, /api/fair/state
miniapp/                   # SPA без сборки: css/app.css, js/{tg,api,ui,app}.js, js/pages/*
bot/                       # aiogram-бот + общая доменная экономика (catalog, repository)
tests/                     # economy (27), gifts/adapters (20), pytest (12)
```

Принципы:

- **Фронтенд не знает маркетплейсов** — работает с единым `Gift`-DTO; поля, которых
  источник не даёт, приходят `null` и отображаются как «Нет данных».
- **Каждый источник — адаптер** с токен-ведром (Portals 1.5 rps), ретраями на
  429/5xx, таймаутами и своим статусом (`/api/sources`).
- **Stale-while-error**: недоступность Portals не ломает приложение — отдаётся
  последний снапшот с пометкой «показан кеш».
- **Изображения**: `/api/img/{slug}` — прокси с дисковым кешем; источник фото —
  Portals -> TonAPI (cache.tonapi.io); если фото нет нигде — 404 и нейтральный
  плейсхолдер на фронте. Случайные картинки и эмодзи запрещены.
- **Секреты** — только на сервере (`BOT_TOKEN`, `PORTALS_TOKEN` через env).

### Provably fair (кейсы)

1. До спина клиент получает `sha256(server_seed)` (`/api/state` -> `fair_hash`,
   `/api/fair/state`).
2. Результат = `sha256(server_seed : client_seed : nonce=0)` -> первые 12 hex ->
   float [0,1) -> взвешенный выбор **в порядке пула**.
3. После спина seed раскрывается; кнопка «проверить локально» пересчитывает хеши
   и маппинг в браузере (SHA-256 реализована на фронте, вектора FIPS сверены).
   Шансы в `/api/cases` отдаются без округления — маппинг совпадает бит-в-бит
   (проверено 20k спинов на сервере и в браузере).

### Экономика (демо)

6 кейсов 12-1300 очков, веса решены линейным солвером: **RTP = 97% точно**,
P(отбить цену) = 34-54%. Каталог: 32 реальные коллекции с фиксированной очковой
стоимостью и живым floor в TON рядом.

---

## Запуск

```bash
pip install -r requirements.txt
uvicorn api.index:app --port 8123          # API + мини-апп на http://localhost:8123/app
python tests/test_gifts.py && pytest tests/ -q && python tests/test_economy.py
```

Env: `BOT_TOKEN` (боевая проверка initData), `PORTALS_TOKEN` (листинги Portals),
`CASINO_DB` (SQLite), `DATA_DIR` (кеш изображений, по умолчанию /tmp/giftum_cache).

## Источники данных — честный статус

| Источник | Что даёт | Статус |
| --- | --- | --- |
| **Portals** (portal-market.com/api) | список 125 коллекций: slug, фото, floor, тираж, листинги, объёмы, 24ч-дельты | OK primary, публичный, лимит ~1.5 rps |
| **TonAPI** (tonapi.io/v2) | адрес NFT-коллекции + превью (фолбэк фото) | OK fallback, публичный |
| **Getgems** | GraphQL закрыт CloudFront (403, проверено 2026-12) | DISABLED, данные не имитируются |
| **Fragment** | публичного API нет (HTML-аукционы) | внешние ссылки через t.me/nft/{slug} |
| Листинги Portals /search | требует токен (401 без него) | подключается env PORTALS_TOKEN |

## Telegram Mini App

- SDK подключён, `themeParams` учитывается (дизайн — авторский dark «Obsidian»),
  safe-area, стабильный viewport, haptics, `BackButton` для шитов,
  `MainButton` для апгрейда, `disableVerticalSwipes`.
- Аутентификация: `X-Telegram-Init-Data` проверяется сервером по официальному
  алгоритму; без валидной подписи и токена — DEV-пользователь (только для отладки).
- iPhone-first: одна рука, нижняя навигация из 5 разделов, bottom-sheets.

## Деплой (Vercel)

Git-интеграция: репозиторий `nxp89s9tsn-alt/tgsoft-web` -> проект `tgsoft-web`
(домен `tgsoft-web.vercel.app`). `vercel.json` собирает `api/index.py`
(`@vercel/python`, `includeFiles: bot/**`) и статику `miniapp/**`
(`@vercel/static`); маршруты: `/api/*` -> функция, `/` и `/app/*` -> мини-апп.
БД на Vercel — `/tmp/casino.db` (эфемерная, для боевого хранения подключите
Turso/Neon — интерфейс репозитория это допускает).
