# -*- coding: utf-8 -*-
"""Роутер подарков: каталог, детальная страница, прокси изображений, статусы источников."""
from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response

from ..core import http_get_bytes
from ..services.gifts import GiftsService
from ..services.images import ImageService

log = logging.getLogger("giftum.router.gifts")


def build_router(gifts: GiftsService, images: ImageService) -> APIRouter:
    router = APIRouter()

    @router.get("/api/gifts")
    def gifts_list(request: Request,
                   search: str = "",
                   sort: str = Query(default="floor_desc",
                                     pattern="^(floor_desc|floor_asc|supply_desc|name_asc)$"),
                   page: int = Query(default=1, ge=1),
                   limit: int = Query(default=24, ge=6, le=48)):
        page_dto = gifts.list(search=search, sort=sort, page=page, limit=limit)
        return page_dto.model_dump()

    @router.get("/api/gifts/{slug}")
    def gift_detail(slug: str):
        g = gifts.detail(slug)
        if g is None:
            raise HTTPException(status_code=404, detail="Коллекция не найдена в живых источниках")
        return g.model_dump()

    @router.get("/api/img/{slug}")
    def gift_image(slug: str):
        """Реальное изображение коллекции из живых источников.
        404 -> фронт рисует плейсхолдер (без эмодзи и случайных картинок)."""
        url = images.resolve(slug)
        if not url:
            raise HTTPException(status_code=404, detail="Изображение недоступно")
        data, ctype = images.load(url)
        if data is None:
            raise HTTPException(status_code=404, detail="Изображение недоступно")
        return Response(content=data, media_type=ctype,
                        headers={"Cache-Control": "public, max-age=86400"})

    @router.get("/api/sources")
    def sources():
        return {"sources": gifts.registry.statuses()}

    return router
