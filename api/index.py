# -*- coding: utf-8 -*-
"""GIFTUM API — сборка приложения (v5: информационная NFT-платформа).

Слои:
  marketplaces/      — адаптеры источников (Portals — primary, TonAPI — фолбэк
                       фото, Getgems — недоступен, помечен disabled)
  services/          — единый каталог (GiftDTO), изображения, initData,
                       MarketSync: серверная синхронизация floor каждые 60 минут
  routers/           — HTTP-контракт (gifts, market, profile)
  ../miniapp/        — статика фронтенда

Казино-механики (кейсы/апгрейды/бонусы) удалены по спецификации: приложение —
информационный интерфейс NFT без ставок, депозитов и случайных выигрышей.

Локальный запуск:  uvicorn api.index:app --port 8123
"""
import os
import sys
from pathlib import Path

# Защита от конфликта телеметрии FastAPI (>=0.129 содержит NativeTelemetry,
# чей вызов _logs.get_logger() несовместим с рантаймом Vercel -> HTTP 500).
# Автоматически активируется, если fastapi когда-нибудь обновят.
os.environ.setdefault("OTEL_SDK_DISABLED", "true")

_ROOT = Path(__file__).resolve().parent.parent
for _p in (str(_ROOT), str(_ROOT / "bot")):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

from .marketplaces.registry import GiftRegistry  # noqa: E402
from .routers import gifts, market, profile  # noqa: E402
from .services.gifts import GiftsService  # noqa: E402
from .services.images import ImageService  # noqa: E402
from .services.market_sync import MarketSync  # noqa: E402

app = FastAPI(title="GIFTUM API", version="5.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_methods=["*"], allow_headers=["*"])

registry = GiftRegistry()
gifts_service = GiftsService(registry)
image_service = ImageService(gifts_service)
market_sync = MarketSync(registry)   # фоновая синхронизация каждые 60 минут

app.include_router(gifts.build_router(gifts_service, image_service, market_sync))
app.include_router(market.build_router(registry, market_sync))
app.include_router(profile.build_router())

# статика мини-аппа (SPA без сборки); на Vercel отдаётся через @vercel/static
_miniapp = _ROOT / "miniapp"
if _miniapp.exists():
    app.mount("/app", StaticFiles(directory=str(_miniapp), html=True), name="miniapp")


@app.get("/api/health")
def health():
    return {"ok": True, "service": "giftum", "version": "5.0.0",
            "sync": market_sync.status()}
