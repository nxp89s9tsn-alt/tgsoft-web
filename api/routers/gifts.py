# -*- coding: utf-8 -*-
"""Роутер подарков: каталог, пакетная выдача, детальная страница,
прокси изображений (фолбэк), статусы источников."""
from __future__ import annotations

import hashlib
import logging

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response

from ..services.gifts import GiftsService
from ..services.images import ImageService
from ..services.market_sync import MarketSync

log = logging.getLogger("giftum.router.gifts")


def build_router(gifts: GiftsService, images: ImageService,
                 sync: MarketSync) -> APIRouter:
    router = APIRouter()

    @router.get("/api/gifts")
    def gifts_list(request: Request,
                   search: str = "",
                   sort: str = Query(default="floor_desc",
                                     pattern="^(floor_desc|floor_asc|supply_desc|name_asc)$"),
                   page: int = Query(default=1, ge=1),
                   limit: int = Query(default=24, ge=6, le=48),
                   slugs: str = Query(default="", max_length=2000)):
        # ленивое обновление: данным больше 60 минут -> фоновый рефреш
        sync.ensure_fresh()
        if slugs.strip():
            want = [s.strip() for s in slugs.split(",") if s.strip()][:50]
            found = gifts.by_slugs(want)
            items = [found[s].model_dump() for s in want if s in found and found[s].sources]
            return {"items": items, "total": len(items), "stale": False,
                    "sync": sync.status()}
        page_dto = gifts.list(search=search, sort=sort, page=page, limit=limit)
        d = page_dto.model_dump()
        d["sync"] = sync.status()
        return d

    @router.get("/api/gifts/{slug}")
    def gift_detail(slug: str):
        sync.ensure_fresh()
        g = gifts.detail(slug)
        if g is None:
            raise HTTPException(status_code=404, detail="Коллекция не найдена в живых источниках")
        return g.model_dump()

    @router.get("/api/img/{slug}")
    def gift_image(slug: str):
        """Серверный прокси изображения. Основной путь — прямые CDN-URL из
        /api/gifts (быстрее); прокси нужен для фото, резолвимых только на сервере.
        404 -> фронт рисует нейтральный плейсхолдер (без случайных картинок)."""
        url = images.resolve(slug)
        if not url:
            raise HTTPException(status_code=404, detail="Изображение недоступно")
        data, ctype = images.load(url)
        if data is None:
            raise HTTPException(status_code=404, detail="Изображение недоступно")
        etag = hashlib.md5(data).hexdigest()
        return Response(content=data, media_type=ctype, headers={
            "Cache-Control": "public, max-age=604800, immutable",
            "ETag": etag,
        })

    @router.get("/api/sources")
    def sources():
        return {"sources": gifts.registry.statuses(), "sync": sync.status()}

    return router
