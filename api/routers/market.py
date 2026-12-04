# -*- coding: utf-8 -*-
"""Роутер рынка: агрегаты из РЕАЛЬНЫХ данных Portals, статус синхронизации,
доступные единицы отображения цен. Никаких выдуманных значений."""
from __future__ import annotations

from fastapi import APIRouter

SYNC_INTERVAL_MIN = 60


def build_router(registry, sync) -> APIRouter:
    router = APIRouter()

    @router.get("/api/market/summary")
    def market_summary():
        rows, stale, err = registry.snapshot()
        sync.ensure_fresh()
        caps = [r.get("market_cap_ton") for r in rows if r.get("market_cap_ton") is not None]
        vols = [r.get("day_volume_ton") for r in rows if r.get("day_volume_ton") is not None]
        supplies = [r.get("supply") for r in rows if r.get("supply") is not None]
        listed = [r.get("listed_count") for r in rows if r.get("listed_count") is not None]
        sales = [r.get("sales_24h") for r in rows if r.get("sales_24h") is not None]
        movers = [r for r in rows if r.get("floor_change_24h") is not None
                  and r.get("floor_ton") is not None]
        movers.sort(key=lambda r: r["floor_change_24h"], reverse=True)

        def brief(r):
            return {"slug": r["slug"], "name": r["name"], "floor_ton": r.get("floor_ton"),
                    "change_24h": r.get("floor_change_24h"), "image": r.get("image")}

        return {
            "collections": len(rows),
            "market_cap": round(sum(caps), 2) if caps else None,
            "day_volume": round(sum(vols), 2) if vols else None,
            "supply": sum(supplies) if supplies else None,
            "listed": sum(listed) if listed else None,
            "sales_24h": sum(sales) if sales else None,
            "movers_up": [brief(r) for r in movers[:6] if r["floor_change_24h"] > 0],
            "movers_down": [brief(r) for r in reversed(movers[-6:])
                            if r["floor_change_24h"] < 0],
            "stale": stale,
            "error": err or None,
            "sync": sync.status(),
        }

    @router.get("/api/market/status")
    def market_status():
        return {"sync": sync.status(), "sources": registry.statuses()}

    @router.get("/api/currency")
    def currency_units():
        """Единицы отображения цен. Только реально существующие данные:
        GRAM — нативная валюта сети (Toncoin ребрендирован в Gram), цены
        Portals номинированы в ней. STARS источниками не предоставляется —
        конверсия не выдумывается."""
        return {
            "default": "gram",
            "units": [
                {"id": "gram", "symbol": "GRAM", "available": True,
                 "note": "Нативная валюта сети TON (ранее TON). Цены Portals."},
                {"id": "stars", "symbol": "STARS", "available": False,
                 "note": "Источники не предоставляют цены в Telegram Stars — "
                         "курс не выдумывается."},
            ],
        }

    return router
