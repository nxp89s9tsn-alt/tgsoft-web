# -*- coding: utf-8 -*-
"""GIFTUM API — сборка приложения.

Слои:
  marketplaces/ — адаптеры внешних источников (Portals — primary, TonAPI — фолбэк,
                  Getgems — недоступен, помечен disabled)
  services/     — единый каталог (GiftDTO), изображения, Telegram initData
  routers/      — HTTP-контракт (gifts, economy)
  ../miniapp/   — статика фронтенда (/app)

Локальный запуск:  uvicorn api.index:app --port 8123
"""
import os
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
for _p in (str(_ROOT), str(_ROOT / "bot")):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

from .marketplaces.registry import GiftRegistry  # noqa: E402
from .routers import economy, gifts  # noqa: E402
from .services.gifts import GiftsService  # noqa: E402
from .services.images import ImageService  # noqa: E402

app = FastAPI(title="GIFTUM API", version="4.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_methods=["*"], allow_headers=["*"])

registry = GiftRegistry()
gifts_service = GiftsService(registry)
image_service = ImageService(gifts_service)

app.include_router(gifts.build_router(gifts_service, image_service))
app.include_router(economy.build_router(gifts_service))

# статика мини-аппа (SPA без сборки); на Vercel отдаётся через @vercel/static
_miniapp = _ROOT / "miniapp"
if _miniapp.exists():
    app.mount("/app", StaticFiles(directory=str(_miniapp), html=True), name="miniapp")


@app.get("/api/health")
def health():
    return {"ok": True, "service": "giftum", "version": "4.0.0"}
