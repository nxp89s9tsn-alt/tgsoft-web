# -*- coding: utf-8 -*-
"""Единые модели данных (DTO). Фронтенд не зависит от конкретного маркетплейса."""
from typing import Optional
from pydantic import BaseModel, Field


class Gift(BaseModel):
    """Коллекционный подарок в едином формате. Поля, которых нет у источника, = null."""
    slug: str                      # стабильный ключ (Portals short_name)
    name: str
    collection: str = "Telegram Gifts"
    image: Optional[str] = None            # реальный URL изображения
    image_source: Optional[str] = None     # portals | tonapi | placeholder
    floor_ton: Optional[float] = None      # живой floor маркетплейса
    floor_change_24h: Optional[float] = None   # доля (0.03 = +3%)
    supply: Optional[int] = None
    listed_count: Optional[int] = None
    sales_24h: Optional[int] = None
    market_cap_ton: Optional[float] = None
    day_volume_ton: Optional[float] = None
    address: Optional[str] = None          # адрес коллекции в TON (если резолвлен)
    external_url: Optional[str] = None     # оригинальная страница гифта
    sources: list[str] = Field(default_factory=list)  # какие источники дали данные
    updated_at: Optional[str] = None       # ISO UTC последнего обновления цены


class GiftPage(BaseModel):
    items: list[Gift]
    total: int
    page: int
    pages: int
    stale: bool = False
    updated_at: Optional[str] = None
    error: Optional[str] = None


class SourceStatus(BaseModel):
    name: str
    kind: str            # primary | fallback | disabled
    status: str          # ok | stale | down | disabled
    detail: str = ""
    updated_at: Optional[str] = None
